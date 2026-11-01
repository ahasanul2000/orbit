# Photos in the knowledge base [KNOWLEDGE-IMAGES · Ahasanul]

Knowledge Base → **Photos**: product photos, posters and price lists the agent
answers from and sends to customers.

## Adding photos

1. Drop or choose up to 10 photos (JPG, PNG, WebP). The browser makes each one
   at most 2000px on its longer side, as a JPEG, so a 30 MB camera photo
   uploads as well under 1 MB.
2. The AI (`brand/gemini`, billed as "Knowledge file import") looks at each
   photo once and writes a name and a description: what it shows, and every
   word printed on it, Bangla kept as Bangla.
3. A person checks and corrects the name and description (a look-alike model
   is easy to get wrong), then adds them.

A photo is a knowledge source of kind `image`: the file is kept in
`public/uploads/knowledge/<workspace>/`, the description is its content, and it
is indexed as `Photo to send: [photo:1a2b3c4d]` followed by the description.
It is switched on for the workspace's active agents like any new source.
Deleting it deletes the file. No database change was needed.

## In a chat

- **Answers:** the description is knowledge like any other, so "payload কত?"
  is answered from the poster's text.
- **Sending:** where a reply can carry photos, the AI is told how: it writes
  `[photo:CODE]` at the end of its reply when the customer asks to see the
  product, or first asks about a product with a photo; at most 2, not one
  already sent. Orbit takes the tags out of the text and sends the photos
  after it, on Messenger, Instagram and WhatsApp, and logs each in the inbox
  as `[Photo: name]` with the image (so the AI sees it was sent). Only the
  agent's own knowledge base photos can be sent.
- **Elsewhere** (web chat, TikTok, comment replies) tags are taken out and no
  photo is sent; the AI isn't told about sending there.
- **Playground:** shows the photos a reply sends under it.

## When the customer sends a photo

- The AI is told: if it can't make out the photo, ask for a clearer, closer
  one. If it can, say what it shows (the product or part, the words on it),
  naming a model only when it is sure. Prices, stock, offers and delivery
  come only from the knowledge base and catalog; when the answer isn't there,
  it says what the photo shows and adds `[handover]`.
- `[handover]`, or no reply at all to a photo, hands the chat to the team the
  usual way: the Page's handoff message, the conversation marked pending and
  tagged `ai_handoff`. What the AI said about the photo is sent first, e.g.
  "This is a Supro Maxi Truck T4." then the handoff message. It works without
  the agent's "Escalate to human" tool.
- A large knowledge base (searched, not read whole) is also searched for a few
  words naming what the photo shows, so "price?" under a photo finds the
  product. That is one small extra AI call, only for photo messages, and only
  when the knowledge base is searched.

## Files outside this folder (tagged `[KNOWLEDGE-IMAGES · Ahasanul]`)

- `src/lib/agent-runtime.server.ts`: the photo rules, the photo search, and
  taking tags out of every reply (`photos` in the result, `sendsPhotos` param).
- `src/lib/meta-webhook.server.ts`, `src/lib/meta-inbox-sync.server.ts`: send
  the photos after the text, and on a photo handover the AI's text before the
  handoff message.
- `src/features/knowledge-context/context.server.ts`: `knowledgeNote(text, photos)`
  and `photoWords` for the search.
- `src/lib/knowledge.functions.ts`: a photo is indexed under its tag; deleting
  it deletes the file.
- `src/routes/_app.knowledge.tsx`: the Photos card, form and thumbnails.
- `src/routes/_app.ai.tsx`, `src/routes/api/ai/chat.ts`: photos in the playground.
- `src/features/knowledge-import/knowledge-import.functions.ts`: `assertCanAdd` exported.
