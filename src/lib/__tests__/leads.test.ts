import { describe, expect, it } from "vitest";

type TestComment = {
  id: string;
  sender_id: string;
  sender_name: string;
  sender_avatar?: string | null;
  message: string;
  platform: string;
  created_at: string;
};

type TestMessage = {
  id: string;
  conversation_id: string;
  ct_id?: string | null;
  ct_full_name?: string | null;
  ct_email?: string | null;
  ct_phone?: string | null;
  ct_custom_fields?: any;
  external_thread_id?: string | null;
  channel: string;
  body: string;
  direction: "inbound" | "outbound";
  created_at: string;
};

function aggregateDailyLeads(
  comments: TestComment[],
  messages: TestMessage[],
  pagination?: { page?: number; pageSize?: number },
) {
  const leadsMap = new Map<string, any>();
  const contactIdToLeadId = new Map<string, string>();
  const psidToLeadId = new Map<string, string>();
  const nameToLeadId = new Map<string, string>();

  // Process Messages
  for (const m of messages) {
    const contactId = m.ct_id || null;
    const psid =
      m.ct_custom_fields?.psid ||
      m.ct_custom_fields?.ig_user_id ||
      m.external_thread_id ||
      null;
    const fullName = (m.ct_full_name || "").trim();
    const normName = fullName.toLowerCase();

    let leadId: string | null = null;
    if (contactId && contactIdToLeadId.has(contactId)) {
      leadId = contactIdToLeadId.get(contactId)!;
    } else if (psid && psidToLeadId.has(psid)) {
      leadId = psidToLeadId.get(psid)!;
    } else if (normName && normName !== "customer" && nameToLeadId.has(normName)) {
      leadId = nameToLeadId.get(normName)!;
    }

    if (!leadId) {
      leadId = contactId ? `contact:${contactId}` : `thread:${m.external_thread_id || m.conversation_id}`;
      leadsMap.set(leadId, {
        id: leadId,
        name: fullName || "Customer",
        email: m.ct_email || null,
        phone: m.ct_phone || null,
        metaSenderId: psid,
        channels: [m.channel],
        hasComment: false,
        hasMessage: true,
        comments: [],
        messages: [],
      });
      if (contactId) contactIdToLeadId.set(contactId, leadId);
      if (psid) psidToLeadId.set(psid, leadId);
      if (normName) nameToLeadId.set(normName, leadId);
    }

    const lead = leadsMap.get(leadId)!;
    lead.messages.push(m);
    lead.hasMessage = true;
    if (!lead.channels.includes(m.channel)) lead.channels.push(m.channel);
  }

  // Process Comments
  for (const c of comments) {
    const senderId = (c.sender_id || "").trim();
    const senderName = (c.sender_name || "").trim();
    const normName = senderName.toLowerCase();

    let leadId: string | null = null;
    if (senderId && psidToLeadId.has(senderId)) {
      leadId = psidToLeadId.get(senderId)!;
    } else if (normName && normName !== "user" && nameToLeadId.has(normName)) {
      leadId = nameToLeadId.get(normName)!;
    }

    if (!leadId) {
      leadId = `comment-sender:${senderId || normName}`;
      leadsMap.set(leadId, {
        id: leadId,
        name: senderName || "Customer",
        email: null,
        phone: null,
        metaSenderId: senderId,
        channels: [c.platform],
        hasComment: true,
        hasMessage: false,
        comments: [],
        messages: [],
      });
      if (senderId) psidToLeadId.set(senderId, leadId);
      if (normName && normName !== "user") nameToLeadId.set(normName, leadId);
    }

    const lead = leadsMap.get(leadId)!;
    lead.comments.push(c);
    lead.hasComment = true;
    if (!lead.channels.includes(c.platform)) lead.channels.push(c.platform);
  }

  const allLeads = Array.from(leadsMap.values());
  const page = Math.max(1, pagination?.page || 1);
  const pageSize = Math.max(1, pagination?.pageSize || 20);
  const totalLeads = allLeads.length;
  const totalPages = Math.max(1, Math.ceil(totalLeads / pageSize));
  const offset = (page - 1) * pageSize;
  const pagedLeads = allLeads.slice(offset, offset + pageSize);

  return {
    page,
    pageSize,
    totalPages,
    totalLeads,
    messageLeadsCount: allLeads.filter((l) => l.hasMessage).length,
    commentLeadsCount: allLeads.filter((l) => l.hasComment).length,
    bothLeadsCount: allLeads.filter((l) => l.hasMessage && l.hasComment).length,
    leads: pagedLeads,
  };
}

describe("Leads Management Aggregation & Deduplication", () => {
  it("merges comments and inbox messages for the same customer into ONE unified lead entry", () => {
    const comments: TestComment[] = [
      {
        id: "c-1",
        sender_id: "psid_faruk",
        sender_name: "S. M. Faruk Hasan",
        message: "দাম কত?",
        platform: "facebook",
        created_at: "2026-11-04T10:00:00Z",
      },
    ];

    const messages: TestMessage[] = [
      {
        id: "m-1",
        conversation_id: "conv-1",
        ct_id: "ct-faruk",
        ct_full_name: "S. M. Faruk Hasan",
        ct_custom_fields: { psid: "psid_faruk" },
        external_thread_id: "psid_faruk",
        channel: "messenger",
        body: "Hello, pickup gari nite chai",
        direction: "inbound",
        created_at: "2026-11-04T10:05:00Z",
      },
      {
        id: "m-2",
        conversation_id: "conv-1",
        ct_id: "ct-faruk",
        ct_full_name: "S. M. Faruk Hasan",
        channel: "messenger",
        body: "Sure sir, what is your location?",
        direction: "outbound",
        created_at: "2026-11-04T10:06:00Z",
      },
    ];

    const result = aggregateDailyLeads(comments, messages);

    // Must be 1 lead, not 2 separate entries!
    expect(result.totalLeads).toBe(1);
    expect(result.bothLeadsCount).toBe(1);
    expect(result.messageLeadsCount).toBe(1);
    expect(result.commentLeadsCount).toBe(1);

    const lead = result.leads[0];
    expect(lead.name).toBe("S. M. Faruk Hasan");
    expect(lead.hasComment).toBe(true);
    expect(lead.hasMessage).toBe(true);
    expect(lead.channels).toContain("messenger");
    expect(lead.channels).toContain("facebook");
    expect(lead.comments.length).toBe(1);
    expect(lead.messages.length).toBe(2);
  });

  it("handles distinct customers accurately without merging separate people", () => {
    const comments: TestComment[] = [
      {
        id: "c-1",
        sender_id: "psid_razib",
        sender_name: "SM Razib",
        message: "Tata gari valo onk",
        platform: "facebook",
        created_at: "2026-11-04T10:00:00Z",
      },
    ];

    const messages: TestMessage[] = [
      {
        id: "m-1",
        conversation_id: "conv-2",
        ct_id: "ct-tanvir",
        ct_full_name: "Tanvir Ahmed",
        channel: "whatsapp",
        body: "Price please",
        direction: "inbound",
        created_at: "2026-11-04T11:00:00Z",
      },
    ];

    const result = aggregateDailyLeads(comments, messages);

    expect(result.totalLeads).toBe(2);
    expect(result.bothLeadsCount).toBe(0);
    expect(result.commentLeadsCount).toBe(1);
    expect(result.messageLeadsCount).toBe(1);
  });

  it("accurately slices leads for pagination and computes totalPages and counts", () => {
    // Generate 25 distinct customer comments
    const comments: TestComment[] = Array.from({ length: 25 }, (_, i) => ({
      id: `c-${i}`,
      sender_id: `psid_cust_${i}`,
      sender_name: `Customer ${i + 1}`,
      message: `Comment message ${i + 1}`,
      platform: "facebook",
      created_at: `2026-11-04T10:${String(i).padStart(2, "0")}:00Z`,
    }));

    // Page 1 with pageSize 10
    const page1 = aggregateDailyLeads(comments, [], { page: 1, pageSize: 10 });
    expect(page1.totalLeads).toBe(25);
    expect(page1.totalPages).toBe(3);
    expect(page1.page).toBe(1);
    expect(page1.pageSize).toBe(10);
    expect(page1.leads.length).toBe(10);
    expect(page1.leads[0].name).toBe("Customer 1");
    expect(page1.leads[9].name).toBe("Customer 10");

    // Page 2 with pageSize 10
    const page2 = aggregateDailyLeads(comments, [], { page: 2, pageSize: 10 });
    expect(page2.leads.length).toBe(10);
    expect(page2.leads[0].name).toBe("Customer 11");
    expect(page2.leads[9].name).toBe("Customer 20");

    // Page 3 with pageSize 10 (remaining 5 leads)
    const page3 = aggregateDailyLeads(comments, [], { page: 3, pageSize: 10 });
    expect(page3.leads.length).toBe(5);
    expect(page3.leads[0].name).toBe("Customer 21");
    expect(page3.leads[4].name).toBe("Customer 25");
  });
});

