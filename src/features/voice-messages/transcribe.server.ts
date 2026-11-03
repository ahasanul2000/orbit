// [VOICE · Ahasanul] Turns a customer's voice message into text, which then goes
// through the same reply as a typed message: knowledge base, common replies,
// photos, handover. The text is kept on the attachment and as the message body,
// so the inbox shows it and later turns can read it.

import { aiChat } from "@/lib/ai-provider.server";
import { downloadUrl, type MediaAttachment } from "@/lib/media.server";

import {
  audioFormat,
  cleanTranscript,
  MAX_VOICE_BYTES,
  MAX_VOICE_SECONDS,
  VOICE_MODELS,
  VOICE_PROMPT,
} from "./types";

type Usage = { workspaceId: string; integrationId: string };

/** Asks each model in turn. Null text means the speech couldn't be made out;
 *  null itself means nobody could answer. */
async function askModels(
  bytes: Uint8Array,
  mime: string | undefined,
  usage: Usage,
): Promise<{ text: string | null } | null> {
  const data = Buffer.from(bytes).toString("base64");
  const format = audioFormat(bytes, mime);
  for (const model of VOICE_MODELS) {
    try {
      const res = await aiChat(
        {
          model,
          temperature: 0,
          messages: [
            {
              role: "user",
              content: [
                { type: "text", text: VOICE_PROMPT },
                { type: "input_audio", input_audio: { data, format } },
              ],
            },
          ],
        },
        { ...usage, feature: "voice_transcript", exactModel: true },
      );
      if (!res.ok) continue;
      const json = (await res.json().catch(() => ({}))) as {
        choices?: Array<{ message?: { content?: string } }>;
      };
      const raw = json.choices?.[0]?.message?.content;
      if (typeof raw === "string") return { text: cleanTranscript(raw) };
    } catch (error) {
      console.error("[voice] transcription failed", model, error);
    }
  }
  return null;
}

/** Reads the voice messages among these attachments, marking each one, and
 *  returns what they said. One that can't be read stays unmarked for the team. */
export async function readVoices(attachments: MediaAttachment[], usage: Usage): Promise<string> {
  const said: string[] = [];
  for (const a of attachments) {
    if (a.type !== "audio" || !a.url) continue;
    if ((a.durationSec ?? 0) > MAX_VOICE_SECONDS) continue;
    const file = await downloadUrl(a.url);
    if (!file || file.bytes.byteLength > MAX_VOICE_BYTES) continue;
    const answer = await askModels(file.bytes, a.mime ?? file.mime, usage);
    if (!answer) continue;
    if (answer.text) {
      a.transcript = answer.text;
      said.push(answer.text);
    } else {
      a.voiceUnclear = true;
    }
  }
  return said.join("\n");
}

/** A voice message nobody could read: the team has to listen to it. */
export function voiceNeedsTeam(attachments: MediaAttachment[]): boolean {
  return attachments.some((a) => a.type === "audio" && !a.transcript && !a.voiceUnclear);
}

/** What the agent should see: a voice message it has the words of isn't media any more. */
export function withoutReadVoices(attachments: MediaAttachment[]): MediaAttachment[] {
  return attachments.filter((a) => !(a.type === "audio" && a.transcript));
}
