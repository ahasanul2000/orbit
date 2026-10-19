// Integration test: Meta (WhatsApp) inbound webhook
//   - upserts a contact when it does not exist
//   - fires the `contact_created` automation trigger for the new contact
import { describe, it, expect, vi, beforeEach } from "vitest";
import { createHmac } from "crypto";

const APP_SECRET = "test-app-secret";
const WORKSPACE_ID = "ws-1";
const INTEGRATION_ID = "int-1";
const WA_ID = "15551234567";

// ---- shared mock state (populated per test) ----
const inserts: Array<{ table: string; data: any }> = [];
const dispatchTrigger = vi.fn(async () => {});

vi.mock("@/lib/automation-dispatcher.server", () => ({ dispatchTrigger }));

vi.mock("@/integrations/orbit/client.server", () => {
  const integRow = {
    id: INTEGRATION_ID,
    workspace_id: WORKSPACE_ID,
    credentials: { app_secret: APP_SECRET },
    status: "connected",
  };
  const createdContact = {
    id: "c-1",
    full_name: "Alice",
    email: null,
    phone: WA_ID,
    tags: ["whatsapp", "inbox"],
    lead_score: null,
  };
  const resolve = (ctx: { table: string; op: string | null }) => {
    if (ctx.table === "integrations") return { data: integRow };
    if (ctx.table === "contacts" && ctx.op === "insert") return { data: createdContact };
    if (ctx.table === "conversations" && ctx.op === "insert") return { data: { id: "conv-1" } };
    // all other selects (messages dedupe, existing contact, existing conv, deployments) → null
    return { data: null };
  };
  const admin = {
    rpc: () => Promise.resolve({ data: null, error: null }),
    from(table: string) {
      const ctx: { table: string; op: string | null } = { table, op: null };
      const b: any = {
        select: () => b,
        insert: (d: any) => {
          ctx.op = "insert";
          inserts.push({ table, data: d });
          return b;
        },
        update: () => {
          ctx.op = "update";
          return b;
        },
        eq: () => b,
        order: () => b,
        limit: () => b,
        maybeSingle: () => Promise.resolve(resolve(ctx)),
        single: () => Promise.resolve(resolve(ctx)),
        // supports `await orbit.from(...).insert(...)` with no terminal
        then: (res: any, rej: any) =>
          Promise.resolve({ data: null, error: null }).then(res, rej),
      };
      return b;
    },
  };
  return { orbitAdmin: admin };
});

function buildWhatsAppPayload() {
  return {
    entry: [
      {
        changes: [
          {
            value: {
              metadata: { phone_number_id: "phone-123" },
              contacts: [{ wa_id: WA_ID, profile: { name: "Alice" } }],
              messages: [
                {
                  from: WA_ID,
                  id: "wamid.TEST1",
                  type: "text",
                  text: { body: "hello" },
                  timestamp: "1700000000",
                },
              ],
            },
          },
        ],
      },
    ],
  };
}

function signedRequest(rawBody: string) {
  const sig =
    "sha256=" + createHmac("sha256", APP_SECRET).update(rawBody).digest("hex");
  return new Request("https://x/api/public/webhooks/meta/whatsapp", {
    method: "POST",
    headers: { "x-hub-signature-256": sig, "content-type": "application/json" },
    body: rawBody,
  });
}

describe("meta webhook: WhatsApp inbound", () => {
  beforeEach(() => {
    inserts.length = 0;
    dispatchTrigger.mockClear();
  });

  it("upserts a new contact and dispatches contact_created", async () => {
    const { handleWebhookPost } = await import("@/lib/meta-webhook.server");
    const raw = JSON.stringify(buildWhatsAppPayload());

    const res = await handleWebhookPost("whatsapp", signedRequest(raw));
    expect(res).toBeDefined();

    // contact upsert
    const contactInsert = inserts.find((i) => i.table === "contacts");
    expect(contactInsert, "expected a contacts insert").toBeTruthy();
    expect(contactInsert!.data).toMatchObject({
      workspace_id: WORKSPACE_ID,
      phone: WA_ID,
      tags: ["whatsapp", "inbox"],
    });

    // automation dispatch
    const contactCreatedCall = (dispatchTrigger.mock.calls as any[]).find(
      (c) => c[0]?.triggerType === "contact_created",
    );
    expect(contactCreatedCall, "expected contact_created dispatch").toBeTruthy();
    const arg = contactCreatedCall[0] as any;
    expect(arg).toMatchObject({
      workspaceId: WORKSPACE_ID,
      triggerType: "contact_created",
      source: "meta.whatsapp.inbox",
    });
    expect(arg.context).toMatchObject({
      contact_id: "c-1",
      contact_phone: WA_ID,
      contact_name: "Alice",
      channel: "whatsapp",
    });
  });

  it("rejects when signature is invalid (no contact insert, no dispatch)", async () => {
    const { handleWebhookPost } = await import("@/lib/meta-webhook.server");
    const raw = JSON.stringify(buildWhatsAppPayload());
    const bad = new Request("https://x/api/public/webhooks/meta/whatsapp", {
      method: "POST",
      headers: { "x-hub-signature-256": "sha256=deadbeef", "content-type": "application/json" },
      body: raw,
    });
    await handleWebhookPost("whatsapp", bad);
    expect(inserts.find((i) => i.table === "contacts")).toBeUndefined();
    expect(
      dispatchTrigger.mock.calls.find((c: any) => c[0]?.triggerType === "contact_created"),
    ).toBeUndefined();
  });
});
