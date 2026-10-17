# Common replies

Sidebar → **Common replies** (`/common-replies`). Fixed answers to common
questions (location, opening hours, EMI…). When a customer's message matches
a keyword, the answer goes out at once instead of asking the AI: instant,
always the same, and free.

Built by Ahasanul. Every change outside this folder is marked
`[COMMON-REPLIES · Ahasanul]`:

```bash
grep -rn "COMMON-REPLIES · Ahasanul" src migrations
```

## How it works

1. Each reply has keywords (Bangla or English), the answer, the agents it is
   for (none picked means all), a mode, and an on switch.
2. Before an agent asks the AI, `runAgentTurn()` (`src/lib/agent-runtime.server.ts`)
   calls `findCommonReply()`. A match is sent as the reply; no AI call, no
   cost. Every channel that runs an agent goes through there: Messenger,
   Instagram, WhatsApp, TikTok, inbox sync and web chat. The agent
   playground (`src/routes/api/ai/chat.ts`) does the same check, so testing
   there shows what customers get.
3. Comment auto-reply does not use agents and is not affected.

## Matching (`match.ts`)

- Case and punctuation (English and Bangla, including ।) are ignored.
- A keyword matches where a word starts, and the word may run on, so
  "ঠিকানা" matches "ঠিকানাটা". Keywords should be whole words ("loc" would
  match "location").
- **Short messages only** (default): the message may be at most the keyword's
  length plus 4 words (at least 6). "showroom কোথায়?" gets the reply; a long
  question that only mentions the keyword goes to the AI.
- **Whenever a keyword appears**: any length.
- Several matches: the longest keyword wins, then the most recently edited.

The page's **Try it** box runs the same code in the browser.

## Safety

`findCommonReply()` never throws. If the table is missing (migration not run)
or the database fails, it returns null and the AI answers exactly as before.

## Files

| File                          | What it does                                    |
| ----------------------------- | ----------------------------------------------- |
| `match.ts`                    | Matching rules and types (safe for the browser) |
| `common-replies.server.ts`    | Database queries, and the pre-AI lookup         |
| `common-replies.functions.ts` | Server functions (workspace members)            |
| `hooks.ts`, `components/`     | The page                                        |

Outside this folder: `src/routes/_app.common-replies.tsx`, one menu line in
`src/lib/navigation.ts`, the hook in `src/lib/agent-runtime.server.ts`, the
playground check in `src/routes/api/ai/chat.ts`, and
`migrations/20261015000000_add_common_replies.sql`.

## Deploying

Run `migrations/20261015000000_add_common_replies.sql` as the role the app
connects with. It only adds one table and can be run twice. To undo it, run
`migrations/20261015000000_add_common_replies.rollback.sql`. Until the
migration runs, agents answer everything with AI, as before.

## Tests

```bash
npx vitest run src/features/common-replies
```
