// [KNOWLEDGE-IMAGES · Ahasanul] Sends a knowledge base photo after the AI's
// text, on Messenger, Instagram or WhatsApp, and logs it in the inbox. Meta
// fetches the photo from our public address.

import { publicImageUrl } from "@/features/ai-posts/storage.server";
import { graphPost, type IntegrationCredentials, type Provider } from "@/lib/meta.server";

import { sentPhotoLabel, type KnowledgePhoto } from "./types";

const mimeOf = (url: string) =>
  url.endsWith(".png") ? "image/png" : url.endsWith(".webp") ? "image/webp" : "image/jpeg";

async function sendImage(
  provider: Provider,
  creds: IntegrationCredentials,
  recipient: string,
  url: string,
): Promise<{ ok: boolean; externalMessageId?: string; error?: string }> {
  const r =
    provider === "whatsapp"
      ? await graphPost(`/${creds.phone_number_id}/messages`, creds.access_token, {
          messaging_product: "whatsapp",
          to: recipient,
          type: "image",
          image: { link: url },
        })
      : await graphPost(
          `/${provider === "messenger" ? creds.page_id : (creds.page_id ?? creds.ig_business_id)}/messages`,
          creds.access_token,
          {
            recipient: { id: recipient },
            message: { attachment: { type: "image", payload: { url, is_reusable: true } } },
            messaging_type: "RESPONSE",
          },
        );
  if (!r.ok) return { ok: false, error: r.body?.error?.message ?? `HTTP ${r.status}` };
  return { ok: true, externalMessageId: r.body?.message_id ?? r.body?.messages?.[0]?.id };
}

export async function sendKnowledgePhotos(params: {
  photos: KnowledgePhoto[];
  provider: Provider;
  creds: IntegrationCredentials;
  recipient: string;
  workspaceId: string;
  conversationId: string;
}) {
  if (params.photos.length === 0) return;
  const { orbitAdmin } = await import("@/integrations/orbit/client.server");
  for (const photo of params.photos) {
    const send = await sendImage(
      params.provider,
      params.creds,
      params.recipient,
      publicImageUrl(photo.url),
    );
    if (!send.ok) {
      console.error("[knowledge-images] photo send failed", {
        provider: params.provider,
        error: send.error,
      });
    }
    const body = sentPhotoLabel(photo.title);
    await orbitAdmin.from("messages").insert({
      workspace_id: params.workspaceId,
      conversation_id: params.conversationId,
      direction: "outbound",
      body,
      attachments: [
        { type: "image", url: photo.url, name: photo.title, mime: mimeOf(photo.url) },
      ] as never,
      external_message_id: send.externalMessageId ?? null,
      delivery_status: send.ok ? "sent" : "failed",
      is_ai: true,
    });
    try {
      const { inboxEvents } = await import("@/lib/inbox-events.server");
      inboxEvents.emit(`inbox:${params.workspaceId}`, {
        type: "message",
        conversationId: params.conversationId,
        provider: params.provider,
        direction: "outbound",
        body,
        isAi: true,
      });
    } catch (e) {
      console.warn("[knowledge-images] inbox event", e);
    }
  }
}
