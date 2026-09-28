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

| File | What it does |
|---|---|
| `types.ts` | Shared types, labels, rules (safe for the browser) |
| `parse.ts` | Reads the model's JSON answer; the default post time |
| `ai-posts.functions.ts` | Server functions the page calls (auth and membership checks) |
| `ai-posts.server.ts` | Database queries |
| `post-ai.server.ts` | Writing the post (any provider with a key), drawing the image (Gemini) |
| `publish.server.ts` | Facebook and Instagram publishing, scheduler |
| `meta-posting.server.ts` | "Connect Facebook Page": its own Facebook Login for posting permissions |
| `storage.server.ts` | Images under `public/uploads/ai-posts/<workspace>/` |
| `hooks.ts`, `components/` | The page |

Outside this folder: `src/routes/_app.posts.tsx`,
`src/routes/api/public/cron/ai-posts.ts`,
`src/routes/api/public/oauth/meta-posting/callback.ts`, one menu line in
`src/lib/navigation.ts`, and `migrations/20260928000000_add_ai_posts.sql`.

The inbox's Meta connection (`public.integrations`, `meta-oauth.*`) is not
changed. Posting uses its own table (`ai_post_accounts`), and connecting or
removing a posting Page never affects the inbox.

## Deploying

1. **Migration:** run `migrations/20260928000000_add_ai_posts.sql` as the
   same database role the app connects with (so that role owns the tables).
   It only adds tables and can safely be run twice.
2. **Cron:** call the endpoint every minute, the same way as the campaigns and
   journeys crons:
   ```
   * * * * * curl -s -X POST https://orbitchatbot.com/api/public/cron/ai-posts > /dev/null
   ```
3. **Meta app** (developers.facebook.com):
   - Facebook Login → Settings → Valid OAuth Redirect URIs: add
     `https://orbitchatbot.com/api/public/oauth/meta-posting/callback`
   - App Review: request `pages_manage_posts`, `pages_read_engagement` and
     `instagram_content_publish`. Until they are approved, only people with a
     role on the app (admin, developer, tester) can connect a Page and post.
4. **Gemini image generation** needs billing on the Gemini key. A free-tier
   key writes text fine, but for images it returns "limit: 0", and the page
   says so. Optional: `AI_POSTS_IMAGE_MODEL` picks the image model (default
   `gemini-3.1-flash-image`), and `AI_POSTS_TEXT_MODEL` picks the writing model.
5. **Instagram** downloads the image from our server, so `PUBLIC_APP_URL` (or
   `APP_URL`) must be the public site address. Facebook gets the file uploaded
   directly and needs nothing extra.

## Tests

```bash
npx vitest run src/features/ai-posts
```
