# AI Posts

Sidebar → **AI Posts** (`/posts`). Chat with AI to write Facebook and Instagram
posts (text and image), add the ones you like to a queue, edit and approve
them, and they publish at the scheduled time.

Built by Ahasanul. Every change outside this folder is marked
`[AI-POSTS · Ahasanul]`:

```bash
grep -rn "AI-POSTS · Ahasanul" src migrations
```

## How it works

1. **Chat** (`post-chat.tsx` → `sendPostChat`). The user writes an idea,
   attaches a photo, or asks the AI to use the Knowledge Base. The AI writes
   the caption, picks platforms, suggests a time, and describes an image, which
   Gemini then draws (`post-ai.server.ts`).
2. **Add to queue** saves the draft as a row in `ai_posts` with status `draft`.
3. **Queue** (`post-queue.tsx`). Edit text, image (AI, upload, remove,
   download), platforms, time and Page. **Approve** sets status `scheduled`.
   Editing an approved post sends it back to `draft`, so nothing publishes
   unless someone approved it.
4. **Publish** (`publish.server.ts`). The cron claims due posts
   (`SKIP LOCKED`, so none is posted twice), posts them to the Facebook Page
   and/or Instagram, and records the result for each platform. A retry after a
   partial failure only sends to the platforms that failed.

Statuses: `draft → scheduled → publishing → posted | failed`.

## Files

| File                                  | What it does                                                           |
| ------------------------------------- | ---------------------------------------------------------------------- |
| `types.ts`                            | Shared types, labels, rules (safe for the browser)                     |
| `parse.ts`                            | Reads the model's JSON answer; the default post time                   |
| `ai-posts.functions.ts`               | Server functions the page calls (auth and membership checks)           |
| `ai-posts.server.ts`                  | Database queries                                                       |
| `post-ai.server.ts`                   | Writing the post (any provider with a key), drawing the image (Gemini) |
| `publish.server.ts`                   | Facebook and Instagram publishing, scheduler                           |
| `targets.server.ts`                   | Pages connected in Settings → Integrations, and whether each may post  |
| `analytics.ts`, `analytics.server.ts` | Analytics tab: shapes and totals; reading numbers from Meta            |
| `storage.server.ts`                   | Images under `public/uploads/ai-posts/<workspace>/`                    |
| `hooks.ts`, `components/`             | The page                                                               |

Outside this folder: `src/routes/_app.posts.tsx`,
`src/routes/api/public/cron/ai-posts.ts`, one menu line in
`src/lib/navigation.ts`, the posting permissions in
`src/lib/meta-oauth.server.ts` (posting and insights, each behind a switch,
see below), and
`migrations/20260928000000_add_ai_posts.sql`.

## Facebook Pages

AI Posts never connects a Page itself. It posts to the Pages connected in
**Settings → Integrations** (`public.integrations`): a Messenger connection
gives the Page's token for Facebook posts, an Instagram connection gives the
linked Instagram account. The picker at the top of AI Posts lists them, and
shows a warning when a connection lacks the posting permission.

One post can go to several Pages (say 3 of 10): pick them at the top for new
posts, or per post in Edit. Each Page and platform is published and recorded
on its own (`results` is keyed `<page id>:<platform>`), so the queue shows
which Pages succeeded, and a retry only resends to the ones that failed.

Those connections only ask Meta for posting permissions when
`META_REQUEST_POSTING_SCOPES=true` is set. Until then the Settings connect
flow is exactly what it was, so the inbox is unaffected.

## Analytics

The **Analytics** tab (`post-analytics.tsx` → `getPostAnalytics` →
`analytics.server.ts`) shows the latest 25 posts on each picked Page and its
Instagram account (manual posts too), plus any older post AI Posts
published, with an **AI** badge on the ones AI Posts published. Totals sit on
top; filters pick Facebook, Instagram or AI posts only.

Nothing is stored: Meta is asked when the tab opens, the answer is kept for
5 minutes, and **Refresh** asks again.

| Number                  | Comes from            | Permission                                                                |
| ----------------------- | --------------------- | ------------------------------------------------------------------------- |
| Likes, comments, shares | the post itself       | `pages_read_engagement` / `instagram_basic` (connections already have it) |
| Reach, views            | the insights endpoint | `read_insights` (Facebook), `instagram_manage_insights` (Instagram)       |

Without the insights permission the posts still show, with reach and views as
"—" and a note saying why. Meta renames insight metrics from time to time
and only knows the new names on newer Graph versions, so each metric is asked
on its own, on v24.0, then v23.0, then the app's v21.0. The first ordinary
post of a Page finds which name and version answer; the Page's other posts
reuse that.

Connections only ask for the insights permissions when
`META_REQUEST_INSIGHTS_SCOPES=true` is set (`[POST-ANALYTICS · Ahasanul]` in
`src/lib/meta-oauth.server.ts`). Unset, the connect flow is unchanged.

## Deploying

1. **Migration:** run `migrations/20260928000000_add_ai_posts.sql` as the
   same database role the app connects with (so that role owns the tables).
   It only adds tables and can safely be run twice.
   To undo it, run `migrations/20260928000000_add_ai_posts.rollback.sql` the
   same way. That drops both tables and every post and chat in them, and
   nothing else.
2. **Cron:** call the endpoint every minute, the same way as the campaigns and
   journeys crons:
   ```
   * * * * * curl -s -X POST https://orbitchatbot.com/api/public/cron/ai-posts > /dev/null
   ```
3. **Meta app and posting permissions:**
   - App Review: request `pages_manage_posts`, `pages_read_engagement` and
     `instagram_content_publish`.
   - Once approved, set `META_REQUEST_POSTING_SCOPES=true` in the server's
     `.env` and restart. Existing customers reconnect Messenger/Instagram once
     in Settings → Integrations to grant posting; AI Posts shows them a
     warning until they do.
   - Before approval, leave it unset: requesting unapproved permissions could
     break the inbox connect flow for customers.
4. **Reach in Analytics (optional):** enable `read_insights` and
   `instagram_manage_insights` on the Meta app (App Review), then set
   `META_REQUEST_INSIGHTS_SCOPES=true` in `.env`, restart, and reconnect the
   Page in Settings → Integrations. Leave it unset until Meta approves, for
   the same reason as the posting switch.
5. **Gemini image generation** needs billing on the Gemini key. A free-tier
   key writes text fine, but for images it returns "limit: 0", and the page
   says so. Optional: `AI_POSTS_IMAGE_MODEL` picks the image model (default
   `gemini-3.1-flash-image`), and `AI_POSTS_TEXT_MODEL` picks the writing model.
6. **Instagram** downloads the image from our server, so `PUBLIC_APP_URL` (or
   `APP_URL`) must be the public site address. Facebook gets the file uploaded
   directly and needs nothing extra.

## Tests

```bash
npx vitest run src/features/ai-posts
```
