# Voice messages [VOICE · Ahasanul]

A customer sends a voice message on Messenger, Instagram or WhatsApp; the agent
reads it and answers in text.

1. The audio is stored as before, and stays playable in the inbox.
2. An AI (`gemini-3.5-flash-lite` through OpenRouter, then `gemini-3.1-flash-lite`)
   writes down what was said. Not `gemini-3.8-flash`: on silence it invents a
   sentence, and the bot then acts on it. Bangla speech comes out in Bangla script, including
   Banglish-style speech, since speech has no script of its own.
3. The text becomes the message: the inbox shows it above the player, and the
   agent answers it like a typed message.

Billed to the Page's owner as "Voice message reading", also when auto-reply is
off, so the team can read it.

## When it can't be read

- **Can't make out the speech:** the agent asks them to send it again or type it.
- **Longer than about 2 minutes (2 MB), or the AI failed:** the Page's handoff
  message goes out and the chat is marked pending for the team.

Messages found by inbox sync are read only when under 15 minutes old, so a sync
doesn't pay to read old conversations.

## Files outside this folder (tagged `[VOICE · Ahasanul]`)

- `src/lib/media.server.ts`: `transcript` and `voiceUnclear` on an attachment.
- `src/lib/meta-webhook.server.ts`, `src/lib/meta-inbox-sync.server.ts`: read
  the voice, answer its words, hand over what can't be read.
- `src/lib/ai-provider.server.ts`: the OpenRouter-only voice model.
- `src/features/accounting/types.ts`: the usage label.
