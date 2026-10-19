# Reply like a person [HUMAN-TOUCH · Ahasanul]

Each agent has three switches, under AI Agents → an agent → "Reply like a person".
All three are on until someone turns one off.

| Switch | What the customer sees | Channels |
| --- | --- | --- |
| Sir / Ma'am by name | The AI reads the customer's name and calls them Sir or Ma'am. If the name doesn't make gender clear, it uses neither. | Messenger, Instagram (name from the profile), WhatsApp |
| Typing… and a natural pause | The message is marked seen and "typing…" shows while the AI writes. The reply comes after about 1–4 s, less the time the AI already took. | Messenger, Instagram, Web Chat (where the widget already shows typing) |
| Short messages | A long reply goes out as 2–3 short messages with a short typing pause between them. A list stays whole. | Messenger, Instagram, WhatsApp |

## How it works

- `human-touch.server.ts` wraps each channel's reply flow:
  - `prepareHumanTouch` reads the switches, shows typing and finds the name.
  - `humanTouchPrompt` adds the name rules, and asks for a blank line between separate thoughts so the reply splits well.
  - `deliverWithHumanTouch` splits the reply and sends it with pauses.
- A reply is held back by at most 7 s in total, so Meta still gets its webhook answer in time.
- Names:
  - A contact's saved name is used when it is a real name.
  - Otherwise the name comes from the Graph API. It is cached for 6 h and never written to the contact.
- None of it can stop a reply. If the table isn't migrated or a Graph call fails, the reply goes out the way it did before.
- Handoff and out-of-hours messages are sent as before, at once and whole.
- **Stickers and likes** (`sticker.ts`): Messenger sends a sticker, the 👍 like
  included, as an "image". The AI now gets it as text instead: "👍", "❤️"
  (Instagram heart) or "[sticker]". It is never shown to the AI as a customer
  photo, and the prompt tells it to answer emoji the way a person would.
- **The Page itself:** the AI is told the Page's name and what its Facebook
  profile says (category, about, phone, address, website). This is cached for
  6 h. A Page with no knowledge base can still say whose Page it is.

## Comments (`comment-reply.server.ts`)

Comment automation answers with the same agent that replies in Messenger: the
one picked in the automation settings, else the one deployed on the Page. It
uses that agent's prompt, knowledge base, model and common replies, the Page's
name and Sir/Ma'am, plus rules for comments:

- **Public reply:** 1–2 sentences, no personal details in public, and for
  anything it can't answer, "message the Page".
- **First DM:** refers to the comment.

It also reads what the post says (the saved caption, else the post's text from Facebook/Instagram, cached 6 h), so "Price?" under a post that sells nothing gets a sensible answer. The automation's own instructions are added as extra guidance. If the Page has
no active agent, the automation uses its old prompts and model, as before.
When a comment gets no reply, the log now says why (`[comment-automation] no reply`).

## Files outside this folder (tagged `[HUMAN-TOUCH · Ahasanul]`)

- `src/lib/meta-webhook.server.ts`: the Meta webhook auto-reply, and stickers read as text.
- `src/lib/meta-inbox-sync.server.ts`: the inbox-sync auto-reply.
- `src/lib/webchat/server.ts`: the pause before a Web Chat AI reply.
- `src/routes/_app.ai.tsx`: the settings card on the agent.
- `src/lib/comment-automation.server.ts`: comment replies and the first DM come from the Page's agent; the reason for no reply is logged.

## Going live

```
psql "<connection>" -v ON_ERROR_STOP=1 -f migrations/20261018100000_add_agent_human_touch.sql
```

Without the migration, replies still use all three switches (the defaults). Only changing a switch fails.
