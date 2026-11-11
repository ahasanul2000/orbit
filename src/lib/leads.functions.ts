import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireOrbitAuth } from "@/integrations/orbit/auth-middleware";
import { sql } from "@/lib/db.server";
import {
  extractPhoneNumber,
  extractAddress,
  extractCustomerName,
  extractProductInterest,
  isPlaceholderName,
  isQualifiedLead,
} from "@/lib/leads-extraction";

export type LeadComment = {
  id: string;
  message: string;
  platform: string;
  createdAt: string;
  postCaption?: string | null;
  postMediaUrl?: string | null;
  aiReplied: boolean;
  aiReplyText?: string | null;
  privateReplySent: boolean;
  integrationName?: string | null;
};

export type LeadMessage = {
  id: string;
  conversationId: string;
  body: string;
  direction: "inbound" | "outbound";
  createdAt: string;
  isAi?: boolean;
  channel: string;
  integrationName?: string | null;
};

export type DailyLead = {
  id: string;
  name: string;
  avatar?: string | null;
  email?: string | null;
  phone?: string | null;
  address?: string | null;
  productName?: string | null;
  isQualified: boolean;
  isPlaceholderName: boolean;
  metaSenderId?: string | null;
  contactId?: string | null;
  channels: string[];
  integrationNames: string[];
  hasComment: boolean;
  hasMessage: boolean;
  totalCommentsCount: number;
  totalMessagesCount: number;
  firstInteractionAt: string;
  lastInteractionAt: string;
  notes?: string | null;
  tags: string[];
  leadScore: number;
  comments: LeadComment[];
  messages: LeadMessage[];
};

export type AvailablePage = {
  id: string;
  name: string;
  provider: string;
  channel: string;
};

export type DailyLeadsResponse = {
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD
  date: string; // YYYY-MM-DD (backward compat: same as startDate)
  totalLeads: number;
  allLeadsCount: number;
  qualifiedLeadsCount: number;
  withPhoneLeadsCount: number;
  messageLeadsCount: number;
  commentLeadsCount: number;
  bothLeadsCount: number;
  page: number;
  pageSize: number;
  totalPages: number;
  availablePages: AvailablePage[];
  leads: DailyLead[];
};

const listDailyLeadsInput = z.object({
  workspaceId: z.string().uuid(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  integrationId: z.string().uuid().optional(),
  channel: z.string().optional(),
  search: z.string().optional(),
  leadFilter: z.enum(["qualified", "all", "with_phone"]).optional().default("qualified"),
  page: z.number().int().min(1).optional().default(1),
  pageSize: z.number().int().min(5).max(100).optional().default(20),
  exportAll: z.boolean().optional(),
});

function getDhakaDate(): string {
  try {
    return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Dhaka" }).format(new Date());
  } catch {
    return new Date().toISOString().split("T")[0];
  }
}

export const listDailyLeads = createServerFn({ method: "POST" })
  .middleware([requireOrbitAuth])
  .inputValidator((i) => listDailyLeadsInput.parse(i))
  .handler(async ({ data, context }): Promise<DailyLeadsResponse> => {
    const access = await import("@/features/users/access.server");
    await access.requireAccess(context.userId, data.workspaceId, "inbox", "comments");

    const todayDhaka = getDhakaDate();
    let startDate = data.startDate || data.date || todayDhaka;
    let endDate = data.endDate || data.startDate || data.date || todayDhaka;
    if (startDate > endDate) {
      [startDate, endDate] = [endDate, startDate];
    }

    // Fetch all connected pages for this workspace (for page-wise dropdown filter)
    const pagesRes = await sql(
      `SELECT id, provider, COALESCE(metadata->>'display_name', metadata->>'name', external_account_id) AS name
       FROM public.integrations
       WHERE workspace_id = $1 AND status = 'connected' AND provider IN ('messenger', 'instagram', 'whatsapp', 'tiktok')
       ORDER BY name ASC`,
      [data.workspaceId],
    );
    const availablePages: AvailablePage[] = (pagesRes.rows || []).map((r: any) => ({
      id: r.id,
      name: r.name || "Connected Page",
      provider: r.provider,
      channel: r.provider === "messenger" ? "facebook" : r.provider,
    }));

    // Check helper user assigned channels
    const memberRes = await sql(
      `SELECT role, permissions, assigned_channels FROM public.workspace_members WHERE workspace_id = $1 AND user_id = $2 LIMIT 1`,
      [data.workspaceId, context.userId],
    );
    const member = memberRes.rows[0];
    let channelFilterComments = "";
    let channelFilterMessages = "";
    const commentParams: any[] = [data.workspaceId, startDate, endDate];
    const messageParams: any[] = [data.workspaceId, startDate, endDate];

    if (member && member.role !== "owner") {
      const assigned: string[] = Array.isArray(member.assigned_channels) ? member.assigned_channels : [];
      if (assigned.length === 0) {
        return {
          startDate,
          endDate,
          date: startDate,
          totalLeads: 0,
          allLeadsCount: 0,
          qualifiedLeadsCount: 0,
          withPhoneLeadsCount: 0,
          messageLeadsCount: 0,
          commentLeadsCount: 0,
          bothLeadsCount: 0,
          page: 1,
          pageSize: data.pageSize ?? 20,
          totalPages: 1,
          availablePages,
          leads: [],
        };
      }
      commentParams.push(assigned);
      channelFilterComments = ` AND c.integration_id = ANY($4::uuid[])`;

      messageParams.push(assigned);
      channelFilterMessages = ` AND (c.integration_id = ANY($4::uuid[]) OR (c.channel = 'webchat' AND EXISTS (SELECT 1 FROM public.integrations wi WHERE wi.id = ANY($4::uuid[]) AND wi.provider = 'webchat' AND wi.workspace_id = c.workspace_id)))`;
    }

    // Page-specific filter
    let pageFilterComments = "";
    let pageFilterMessages = "";
    if (data.integrationId) {
      commentParams.push(data.integrationId);
      pageFilterComments = ` AND c.integration_id = $${commentParams.length}::uuid`;

      messageParams.push(data.integrationId);
      pageFilterMessages = ` AND c.integration_id = $${messageParams.length}::uuid`;
    }

    // 1. Fetch Comments created in date range [startDate, endDate] (in Asia/Dhaka timezone)
    const commentsRes = await sql(
      `
      SELECT 
        c.id, c.workspace_id, c.integration_id, c.post_id, c.platform,
        c.external_comment_id, c.sender_id, c.sender_name, c.sender_avatar,
        c.message, c.ai_replied, c.ai_reply_text, c.private_reply_sent, c.created_at,
        p.caption AS post_caption, p.media_url AS post_media_url,
        COALESCE(i.metadata->>'display_name', i.metadata->>'name', 'Facebook Page') AS integration_name
      FROM public.social_comments c
      LEFT JOIN public.social_posts p ON p.id = c.post_id
      LEFT JOIN public.integrations i ON i.id = c.integration_id
      WHERE c.workspace_id = $1 
        AND c.is_from_page = false
        AND (c.created_at AT TIME ZONE 'Asia/Dhaka')::date >= $2::date
        AND (c.created_at AT TIME ZONE 'Asia/Dhaka')::date <= $3::date
        ${channelFilterComments}
        ${pageFilterComments}
      ORDER BY c.created_at DESC;
      `,
      commentParams,
    );

    // 2. Fetch Messages created in date range [startDate, endDate] (in Asia/Dhaka timezone)
    const messagesRes = await sql(
      `
      SELECT 
        m.id, m.conversation_id, m.direction, m.body, m.created_at, m.is_ai,
        c.channel, c.external_thread_id, c.contact_id, c.integration_id,
        ct.id AS ct_id, ct.full_name AS ct_full_name, ct.email AS ct_email, 
        ct.phone AS ct_phone, ct.notes AS ct_notes, ct.tags AS ct_tags, 
        ct.lead_score AS ct_lead_score, ct.custom_fields AS ct_custom_fields,
        COALESCE(i.metadata->>'display_name', i.metadata->>'name', 'Inbox Channel') AS integration_name
      FROM public.messages m
      JOIN public.conversations c ON c.id = m.conversation_id
      LEFT JOIN public.contacts ct ON ct.id = c.contact_id
      LEFT JOIN public.integrations i ON i.id = c.integration_id
      WHERE c.workspace_id = $1
        AND (m.created_at AT TIME ZONE 'Asia/Dhaka')::date >= $2::date
        AND (m.created_at AT TIME ZONE 'Asia/Dhaka')::date <= $3::date
        ${channelFilterMessages}
        ${pageFilterMessages}
      ORDER BY m.created_at DESC;
      `,
      messageParams,
    );

    const commentsRows = commentsRes.rows || [];
    const messagesRows = messagesRes.rows || [];

    // 3. Deduplication and Unified Customer Aggregation
    const leadsMap = new Map<string, DailyLead>();
    const contactIdToLeadId = new Map<string, string>();
    const psidToLeadId = new Map<string, string>();
    const nameToLeadId = new Map<string, string>();

    // Process Messages first
    for (const m of messagesRows) {
      // Exclude Meta automated comment referral boilerplate
      const bodyText = typeof m.body === "string" ? m.body : "";
      if (bodyText.startsWith("You are responding to a user comment to a post on your Page")) {
        continue;
      }

      const contactId = m.ct_id || null;
      const psid =
        (m.ct_custom_fields as any)?.psid ||
        (m.ct_custom_fields as any)?.ig_user_id ||
        m.external_thread_id ||
        null;
      const fullName = (m.ct_full_name || "").trim();
      const normName = fullName.toLowerCase();

      let leadId: string | null = null;
      if (contactId && contactIdToLeadId.has(contactId)) {
        leadId = contactIdToLeadId.get(contactId)!;
      } else if (psid && psidToLeadId.has(psid)) {
        leadId = psidToLeadId.get(psid)!;
      } else if (normName && !isPlaceholderName(normName) && nameToLeadId.has(normName)) {
        leadId = nameToLeadId.get(normName)!;
      }

      if (!leadId) {
        leadId = contactId ? `contact:${contactId}` : `thread:${m.external_thread_id || m.conversation_id}`;
        const newLead: DailyLead = {
          id: leadId,
          name: fullName || "Customer",
          avatar: null,
          email: m.ct_email || null,
          phone: m.ct_phone || null,
          address: null,
          productName: null,
          isQualified: false,
          isPlaceholderName: isPlaceholderName(fullName),
          metaSenderId: psid,
          contactId,
          channels: [m.channel],
          integrationNames: m.integration_name ? [m.integration_name] : [],
          hasComment: false,
          hasMessage: true,
          totalCommentsCount: 0,
          totalMessagesCount: 0,
          firstInteractionAt: m.created_at,
          lastInteractionAt: m.created_at,
          notes: m.ct_notes || null,
          tags: Array.isArray(m.ct_tags) ? m.ct_tags : [],
          leadScore: Number(m.ct_lead_score) || 0,
          comments: [],
          messages: [],
        };
        leadsMap.set(leadId, newLead);

        if (contactId) contactIdToLeadId.set(contactId, leadId);
        if (psid) psidToLeadId.set(psid, leadId);
        if (normName && !isPlaceholderName(normName)) {
          nameToLeadId.set(normName, leadId);
        }
      }

      const lead = leadsMap.get(leadId)!;
      lead.messages.push({
        id: m.id,
        conversationId: m.conversation_id,
        body: bodyText,
        direction: m.direction as "inbound" | "outbound",
        createdAt: m.created_at,
        isAi: Boolean(m.is_ai),
        channel: m.channel,
        integrationName: m.integration_name || null,
      });
      lead.totalMessagesCount++;
      lead.hasMessage = true;
      if (!lead.channels.includes(m.channel)) lead.channels.push(m.channel);
      if (m.integration_name && !lead.integrationNames.includes(m.integration_name)) {
        lead.integrationNames.push(m.integration_name);
      }

      // Auto-extract phone and address from inbound customer message
      if (m.direction === "inbound" && bodyText) {
        if (!lead.phone) {
          const ph = extractPhoneNumber(bodyText);
          if (ph) lead.phone = ph;
        }
        if (!lead.address) {
          const addr = extractAddress(bodyText);
          if (addr) lead.address = addr;
        }
      }

      if (new Date(m.created_at) < new Date(lead.firstInteractionAt)) {
        lead.firstInteractionAt = m.created_at;
      }
      if (new Date(m.created_at) > new Date(lead.lastInteractionAt)) {
        lead.lastInteractionAt = m.created_at;
      }
    }

    // Process Comments second
    for (const c of commentsRows) {
      const senderId = (c.sender_id || "").trim();
      const senderName = (c.sender_name || "").trim();
      const normName = senderName.toLowerCase();

      let leadId: string | null = null;
      if (senderId && psidToLeadId.has(senderId)) {
        leadId = psidToLeadId.get(senderId)!;
      } else if (normName && !isPlaceholderName(normName) && nameToLeadId.has(normName)) {
        leadId = nameToLeadId.get(normName)!;
      }

      if (!leadId) {
        leadId = `comment-sender:${senderId || normName || c.id}`;
        const newLead: DailyLead = {
          id: leadId,
          name: senderName && !isPlaceholderName(senderName) ? senderName : "Customer",
          avatar: c.sender_avatar || null,
          email: null,
          phone: null,
          address: null,
          productName: null,
          isQualified: false,
          isPlaceholderName: isPlaceholderName(senderName),
          metaSenderId: senderId || null,
          contactId: null,
          channels: [c.platform],
          integrationNames: c.integration_name ? [c.integration_name] : [],
          hasComment: true,
          hasMessage: false,
          totalCommentsCount: 0,
          totalMessagesCount: 0,
          firstInteractionAt: c.created_at,
          lastInteractionAt: c.created_at,
          notes: null,
          tags: [],
          leadScore: 0,
          comments: [],
          messages: [],
        };
        leadsMap.set(leadId, newLead);

        if (senderId) psidToLeadId.set(senderId, leadId);
        if (normName && !isPlaceholderName(normName)) {
          nameToLeadId.set(normName, leadId);
        }
      }

      const lead = leadsMap.get(leadId)!;
      lead.comments.push({
        id: c.id,
        message: c.message,
        platform: c.platform,
        createdAt: c.created_at,
        postCaption: c.post_caption || null,
        postMediaUrl: c.post_media_url || null,
        aiReplied: Boolean(c.ai_replied),
        aiReplyText: c.ai_reply_text || null,
        privateReplySent: Boolean(c.private_reply_sent),
        integrationName: c.integration_name || null,
      });
      lead.totalCommentsCount++;
      lead.hasComment = true;
      if (!lead.channels.includes(c.platform)) lead.channels.push(c.platform);
      if (c.integration_name && !lead.integrationNames.includes(c.integration_name)) {
        lead.integrationNames.push(c.integration_name);
      }
      if (!lead.avatar && c.sender_avatar) lead.avatar = c.sender_avatar;
      if (!lead.metaSenderId && senderId) lead.metaSenderId = senderId;
      if (lead.name === "Customer" && senderName && senderName !== "User") {
        lead.name = senderName;
      }

      // Auto-extract phone and address from customer comment
      if (c.message) {
        if (!lead.phone) {
          const ph = extractPhoneNumber(c.message);
          if (ph) lead.phone = ph;
        }
        if (!lead.address) {
          const addr = extractAddress(c.message);
          if (addr) lead.address = addr;
        }
      }

      if (new Date(c.created_at) < new Date(lead.firstInteractionAt)) {
        lead.firstInteractionAt = c.created_at;
      }
      if (new Date(c.created_at) > new Date(lead.lastInteractionAt)) {
        lead.lastInteractionAt = c.created_at;
      }
    }

    // 4. Enrich comment-only leads with public.contacts if existing in DB
    const commentOnlyLeads = Array.from(leadsMap.values()).filter((l) => !l.contactId);
    if (commentOnlyLeads.length > 0) {
      const psids = commentOnlyLeads.map((l) => l.metaSenderId).filter(Boolean) as string[];
      const names = commentOnlyLeads.map((l) => l.name.toLowerCase()).filter((n) => n && n !== "user");

      if (psids.length > 0 || names.length > 0) {
        try {
          const enrichRes = await sql(
            `
            SELECT id, full_name, email, phone, notes, tags, lead_score, custom_fields
            FROM public.contacts
            WHERE workspace_id = $1
              AND (
                ($2::text[] IS NOT NULL AND custom_fields->>'psid' = ANY($2::text[]))
                OR
                ($2::text[] IS NOT NULL AND custom_fields->>'ig_user_id' = ANY($2::text[]))
                OR
                ($3::text[] IS NOT NULL AND LOWER(full_name) = ANY($3::text[]))
              );
            `,
            [data.workspaceId, psids.length ? psids : null, names.length ? names : null],
          );

          for (const row of enrichRes.rows) {
            const rowPsid = (row.custom_fields as any)?.psid || (row.custom_fields as any)?.ig_user_id;
            const rowNorm = (row.full_name || "").toLowerCase().trim();

            for (const lead of commentOnlyLeads) {
              if (
                (rowPsid && lead.metaSenderId === rowPsid) ||
                (rowNorm && lead.name.toLowerCase().trim() === rowNorm)
              ) {
                lead.contactId = row.id;
                if (!lead.email && row.email) lead.email = row.email;
                if (!lead.phone && row.phone) lead.phone = row.phone;
                if (!lead.notes && row.notes) lead.notes = row.notes;
                if (Array.isArray(row.tags) && row.tags.length > 0) lead.tags = row.tags;
                if (row.lead_score) lead.leadScore = Number(row.lead_score) || 0;
                break;
              }
            }
          }
        } catch (enrichErr) {
          console.warn("[leads-functions] Contact enrichment notice:", enrichErr);
        }
      }
    }

    // 5. Fetch known catalog product names (if any defined in products table)
    let catalogNames: string[] = [];
    try {
      const prodRes = await sql(`SELECT name FROM public.products WHERE workspace_id = $1 LIMIT 50`, [data.workspaceId]);
      catalogNames = (prodRes.rows || []).map((r: any) => r.name).filter(Boolean);
    } catch {
      // Non-fatal
    }

    // 6. Enrich each lead with Name upgrade, Product detection, and Lead Qualification
    for (const lead of leadsMap.values()) {
      lead.isPlaceholderName = isPlaceholderName(lead.name);

      // Customer-only inbound messages & comments (strictly exclude outbound bot/agent replies)
      const customerInboundMessages = lead.messages.filter((m) => m.direction === "inbound");
      const customerInboundTexts = customerInboundMessages.map((m) => m.body).filter(Boolean);
      const customerCommentsTexts = lead.comments.map((c) => c.message).filter(Boolean);
      const customerTexts = [...customerInboundTexts, ...customerCommentsTexts];
      const postCaptions = lead.comments.map((c) => c.postCaption || "").filter(Boolean);

      // Auto-upgrade placeholder names ONLY if customer explicitly shared their name in customer message
      if (lead.isPlaceholderName) {
        for (const t of customerTexts) {
          const extractedName = extractCustomerName(t);
          if (extractedName) {
            lead.name = extractedName;
            lead.isPlaceholderName = false;
            if (lead.contactId) {
              sql(
                `UPDATE public.contacts SET full_name = $1, updated_at = NOW() WHERE id = $2 AND full_name ~* '^(messenger|instagram|whatsapp|tiktok)\\s+\\S{1,6}$'`,
                [extractedName, lead.contactId],
              ).catch(() => { });
            }
            break;
          }
        }
      }

      // Detect product interest:
      // 1. Check customer's explicit inquiry text
      let matchedProduct: string | null = null;
      for (const t of customerTexts) {
        matchedProduct = extractProductInterest(t, catalogNames);
        if (matchedProduct) break;
      }

      // 2. Check the post caption that the customer engaged with
      if (!matchedProduct && postCaptions.length > 0) {
        for (const caption of postCaptions) {
          matchedProduct = extractProductInterest(caption, catalogNames);
          if (matchedProduct) break;
        }
      }

      // 3. Fallback: check connected integration / page title
      if (!matchedProduct && lead.integrationNames.length > 0) {
        for (const integ of lead.integrationNames) {
          matchedProduct = extractProductInterest(integ, catalogNames);
          if (matchedProduct) break;
        }
      }
      lead.productName = matchedProduct || null;

      // Sync phone to contacts if contact has missing phone
      if (lead.contactId && lead.phone) {
        sql(
          `UPDATE public.contacts SET phone = $1, updated_at = NOW() WHERE id = $2 AND (phone IS NULL OR phone = '')`,
          [lead.phone, lead.contactId],
        ).catch(() => { });
      }

      // Lead qualification: strictly evaluate customer's inbound messages & comments
      lead.isQualified = isQualifiedLead({
        phone: lead.phone,
        address: lead.address,
        productName: lead.productName,
        messagesText: customerInboundTexts.join(" "),
        commentsText: customerCommentsTexts.join(" "),
      });
    }

    let allLeads = Array.from(leadsMap.values());

    // 7. Optional channel and search filters
    if (data.channel) {
      if (data.channel === "facebook") {
        allLeads = allLeads.filter((l) => l.channels.includes("facebook") || l.channels.includes("messenger"));
      } else {
        allLeads = allLeads.filter((l) => l.channels.includes(data.channel!));
      }
    }

    if (data.search && data.search.trim()) {
      const q = data.search.toLowerCase().trim();
      allLeads = allLeads.filter(
        (l) =>
          l.name.toLowerCase().includes(q) ||
          (l.email && l.email.toLowerCase().includes(q)) ||
          (l.phone && l.phone.includes(q)) ||
          (l.address && l.address.toLowerCase().includes(q)) ||
          (l.productName && l.productName.toLowerCase().includes(q)) ||
          l.comments.some((c) => c.message.toLowerCase().includes(q)) ||
          l.messages.some((m) => m.body.toLowerCase().includes(q)),
      );
    }

    // Sort leads by most recent interaction first
    allLeads.sort((a, b) => new Date(b.lastInteractionAt).getTime() - new Date(a.lastInteractionAt).getTime());

    // Sort internal comments & messages chronologically descending
    for (const lead of allLeads) {
      lead.comments.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
      lead.messages.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    }

    // Summary counts before applying leadFilter
    const totalAllLeads = allLeads.length;
    const qualifiedLeadsCount = allLeads.filter((l) => l.isQualified).length;
    const withPhoneLeadsCount = allLeads.filter((l) => Boolean(l.phone)).length;
    const messageLeadsCount = allLeads.filter((l) => l.hasMessage).length;
    const commentLeadsCount = allLeads.filter((l) => l.hasComment).length;
    const bothLeadsCount = allLeads.filter((l) => l.hasMessage && l.hasComment).length;

    // Apply lead qualification filter (default: "qualified")
    const filterMode = data.leadFilter || "qualified";
    let filteredLeads = allLeads;
    if (filterMode === "qualified") {
      filteredLeads = allLeads.filter((l) => l.isQualified);
    } else if (filterMode === "with_phone") {
      filteredLeads = allLeads.filter((l) => Boolean(l.phone));
    }

    const totalLeads = filteredLeads.length;

    // Server-side Pagination or Full Export
    const isExport = Boolean(data.exportAll);
    const page = Math.max(1, data.page ?? 1);
    const pageSize = Math.max(5, Math.min(100, data.pageSize ?? 20));
    const totalPages = isExport ? 1 : Math.max(1, Math.ceil(totalLeads / pageSize));
    const currentPage = isExport ? 1 : Math.min(page, totalPages);
    const offset = (currentPage - 1) * pageSize;
    const pagedLeads = isExport ? filteredLeads : filteredLeads.slice(offset, offset + pageSize);

    return {
      startDate,
      endDate,
      date: startDate,
      totalLeads,
      allLeadsCount: totalAllLeads,
      qualifiedLeadsCount,
      withPhoneLeadsCount,
      messageLeadsCount,
      commentLeadsCount,
      bothLeadsCount,
      page: currentPage,
      pageSize: isExport ? totalLeads : pageSize,
      totalPages,
      availablePages,
      leads: pagedLeads,
    };
  });

export const updateLeadContactName = createServerFn({ method: "POST" })
  .middleware([requireOrbitAuth])
  .inputValidator((i) =>
    z
      .object({
        workspaceId: z.string().uuid(),
        contactId: z.string().uuid().optional().nullable(),
        metaSenderId: z.string().optional().nullable(),
        newName: z.string().min(1).max(100),
      })
      .parse(i),
  )
  .handler(async ({ data, context }) => {
    const access = await import("@/features/users/access.server");
    await access.requireAccess(context.userId, data.workspaceId, "inbox");

    const cleanName = data.newName.trim();
    if (!cleanName) {
      throw new Error("Customer name cannot be empty");
    }

    if (data.contactId) {
      await sql(
        `UPDATE public.contacts SET full_name = $1, updated_at = NOW() WHERE id = $2 AND workspace_id = $3`,
        [cleanName, data.contactId, data.workspaceId],
      );
    }

    if (data.metaSenderId) {
      // Update social comments for this sender so future lead queries and history show real name
      await sql(
        `UPDATE public.social_comments SET sender_name = $1 WHERE workspace_id = $2 AND sender_id = $3`,
        [cleanName, data.workspaceId, data.metaSenderId],
      ).catch(() => {});

      // If contact didn't exist yet for this comment sender, insert one
      if (!data.contactId) {
        await sql(
          `INSERT INTO public.contacts (workspace_id, full_name, custom_fields, tags, created_at, updated_at)
           VALUES ($1, $2, jsonb_build_object('psid', $3::text, 'source', 'lead_rename'), ARRAY['lead'], NOW(), NOW())
           ON CONFLICT DO NOTHING`,
          [data.workspaceId, cleanName, data.metaSenderId],
        ).catch(() => {});
      }
    }

    return { success: true, name: cleanName };
  });

