# AI keys (bring your own key)

Sidebar → **AI keys** (`/ai-keys`). A workspace on the **Subscription mode**
(Billing → Plan mode ↔ Subscription mode, paid up) adds its own provider keys
and its agents answer with them instead of Orbit AI. The workspace pays the
provider; Orbit only charges the subscription.

Built by Ahasanul. Every change outside this folder is marked
`[BYOK · Ahasanul]`:

```bash
grep -rn "BYOK · Ahasanul" src migrations
```

## Who answers with what (`access.server.ts`)

| Billing                                   | AI                                                                 |
| ----------------------------------------- | ------------------------------------------------------------------ |
| Subscription mode, paid up, a key enabled | Own keys. With a valid plan too, the **AI source** switch decides. |
| Subscription ended / no key               | Orbit AI (plan)                                                    |
| Plan mode                                 | Orbit AI (plan)                                                    |

Plan tokens: Orbit AI and the free model count against the plan's monthly
**AI tokens** (`-1` = no limit), counted per calendar month from `ai_usage`.
Own-key tokens never count. When a plan has ended or its tokens are used up,
replies turn **off** — but only after a platform admin turns on **Stop AI
replies when plan tokens run out** (Admin → Accounting). It is off by
default, so nothing changes for anyone until then.

Any error while deciding (tables not migrated, a column missing) means Orbit
AI, exactly as before.

## Pieces

| File                              | What it does                                                    |
| --------------------------------- | --------------------------------------------------------------- |
| `types.ts`                        | Providers, shapes (safe for the browser)                        |
| `crypto.server.ts`                | AES-256-GCM for keys at rest                                    |
| `access.server.ts`                | The rules above, cached 30 s per workspace                      |
| `keys.server.ts`                  | Save, list (last 4 only), switch, delete, decrypt for replies   |
| `test.server.ts`                  | Checks a key with a one-word reply (OpenRouter: key info)       |
| `byok.functions.ts`, `hooks.ts`   | Server functions (owners and admins manage keys)                |
| `components/ai-keys-page.tsx`     | The page                                                        |
| `components/ai-source-switch.tsx` | My API keys ↔ Orbit AI, also shown above the agent model picker |

Outside this folder: `aiChat()` in `src/lib/ai-provider.server.ts` routes a
workspace's replies to its keys (`ownRouteFor`); the agent model list
(`listAvailableModels`, `useAvailableModels`) shows only the brands its keys
cover; AI Posts writes and draws with its keys; Accounting records those
replies as `own_key` (৳0 to us, the provider's estimate shown apart) and
shows free-model and own-key tokens separately; the admin switch lives on the
Admin Accounting page.

## Deploying

1. Run `migrations/20261017100000_add_workspace_ai_keys.sql` as the app's
   database role (two new tables). Undo with the `.rollback.sql`.
2. Nothing to set up. If the server has `BYOK_ENCRYPTION_KEY` (or
   `JWT_SECRET`) in its `.env`, keys are encrypted with it; otherwise they are
   stored as they are, like the platform's own provider keys. Setting
   `BYOK_ENCRYPTION_KEY` later is optional and safer; changing a secret after
   keys are saved makes those keys unreadable (workspaces re-enter them).

## Tests

```bash
npx vitest run src/features/byok
```
