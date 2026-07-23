# Orbit AI — Launch Readiness Plan

The request spans ~20 subsystems. Building them all in one turn would ship broken glue everywhere. I'll deliver in phases, each independently useful and verified before moving on. Existing modules, design system, and routes stay untouched — only extended.

## Phase 1 — Subscription & Usage Foundation (this batch)
The spine everything else hangs off.

1. **Plans catalog** (`plans` table + seed): Free Trial, Starter, Professional, Business, Enterprise, each with limits (team_members, ai_tokens, monthly_messages, contacts, storage_mb, kb_mb, automations, campaigns, channels) and price_monthly/yearly.
2. **Extend `subscriptions`**: `plan_id`, `status` (trialing/active/past_due/canceled), `current_period_end`, `cancel_at_period_end`, `provider`, `provider_subscription_id`, `trial_ends_at`.
3. **`usage_counters` table**: workspace_id + metric + period (month bucket) + value; RPC `increment_usage(metric, delta)` (SECURITY DEFINER).
4. **`usage_events`** append log for audit.
5. **Server fns** (`src/lib/billing.functions.ts`): `getCurrentPlan`, `getUsage`, `changePlan` (owner-only, stub provider hook), `checkLimit(metric)`.
6. **UI**: rewrite `/billing` to read live plan + usage from DB, keep current visual design. Add reusable `<UsageMeter />` and `useLimit()` hook that surfaces warnings at 80% / blocks at 100%.
7. **Owner-gated plan change** with confirm dialog.

## Phase 2 — Payments (Stripe first, seamless)
- Run `recommend_payment_provider` → `enable_stripe_payments`.
- Products/prices per plan via `batch_create_product`.
- Checkout server fn + `/api/public/webhooks/stripe` route → updates `subscriptions`, writes `invoices` table, handles `invoice.payment_failed` → past_due.
- Customer portal link, invoice history in `/billing`.
- Paddle + SSLCommerz deferred to Phase 2b (SSLCommerz is BYO — needs merchant creds).

## Phase 3 — Super Admin
- `app_role` gets `super_admin`; seeded via migration for the first workspace owner or a manual grant.
- New route tree `/admin/*` (separate layout, gated by `has_role(uid, 'super_admin')`), reusing design system.
- Screens: overview (workspaces, MRR/ARR from `subscriptions` + `invoices`, churn), workspaces list, users list, subscriptions, revenue, feature flags, announcements, maintenance mode.
- `feature_flags`, `announcements`, `platform_settings` tables.

## Phase 4 — Platform Hardening
- **Background jobs**: pg_cron + `/api/public/hooks/*` for retry queue, campaign send, usage rollup, DLQ table.
- **Audit logs**: writer helper + admin viewer (table already exists).
- **API keys**: hash-at-rest, per-key rate limit (token bucket in Postgres), `/api/v1/*` sample endpoints with versioning + docs page.
- **Monitoring**: `/admin/health` reading `cron.job_run_details`, edge fn logs, webhook success rates.
- **Notifications**: unify in-app (`notifications` table) + email via existing email infra; toast bridge.

## Phase 5 — Growth & Polish
- **Onboarding wizard** on first login (checklist persisted on workspace).
- **PWA**: manifest, service worker, install prompt, offline shell.
- **SEO**: landing route metadata pass, sitemap.xml + robots.txt server routes, JSON-LD.
- **Help Center**: expand existing `/help` with searchable docs (MDX or DB-backed), ticket form → `support_tickets` table.
- **Backup/Export**: workspace JSON export server fn; import validator.
- **A11y sweep**: focus rings, ARIA on custom widgets, keyboard shortcuts index.
- **Perf**: route-level code splitting audit, image lazy-loading, virtualized lists on Inbox/Contacts/CRM if >200 rows.

## Explicitly Out of Scope (needs your input)
- **SSLCommerz / Paddle live keys** — BYO merchant accounts required.
- **SMTP / AI provider keys** in System Settings — real values needed; UI will store via `secrets--add_secret`.
- **2FA enrollment UI** — Supabase MFA API works, but requires design decisions on recovery flow.
- **Push notifications** — needs VAPID keys + user consent flow; will scaffold service worker only.

## Technical Notes
- All new tables: `GRANT` + RLS + `service_role` grants in the same migration.
- Usage increments happen server-side inside the operation that consumes the resource (message send, AI call) via `increment_usage` RPC — never trust the client.
- Limits enforced in server fns before the operation, not in UI.
- Billing webhooks under `/api/public/webhooks/*` verify HMAC signature before any DB write.
- Super admin routes live at `/_admin/*` layout with server-side `has_role` recheck on every protected server fn (defense in depth).

## Proposal
**I'll start with Phase 1 (Subscriptions + Usage) in the next turn** — it unblocks everything else and is fully verifiable on its own. Confirm this order, or tell me to reprioritize (e.g. "Super Admin first" or "Payments before usage tracking"). Also confirm:

1. Provider order for Phase 2: **Stripe only for launch**, or must Paddle/SSLCommerz ship together?
2. Who is the first super admin — your logged-in account email?
3. Trial length for Free Trial plan — 14 days?
