// [ACCOUNTING · Ahasanul] The Accounting report for platform admins: each
// user's tokens and cost by model and feature, the connections nobody can be
// billed for yet, and the dollar-to-taka rate.

import { sql } from "@/lib/db.server";

import {
  REPORT_UTC_OFFSET,
  type UnownedConnection,
  type UsageFeature,
  type UsageReport,
  type UserUsage,
} from "./types";

const RATE_KEY = "ai_usage_usd_to_bdt";
/** Used until a platform admin sets the rate. */
export const DEFAULT_USD_TO_BDT = 122;

export async function requirePlatformAdmin(userId: string): Promise<void> {
  const { rows } = await sql<{ ok: number }>(
    `select 1 as ok from public.platform_admins where user_id = $1 limit 1`,
    [userId],
  );
  if (!rows[0]) throw new Error("Only platform admins can see Accounting.");
}

/** The longest range one report covers. */
export const MAX_RANGE_DAYS = 366;

/** The first moment of `from` and of the day after `to`, in Bangladesh time,
 *  as UTC timestamps. Both days are included. */
export function rangeBounds(from: string, to: string): [string, string] {
  const start = new Date(`${from}T00:00:00${REPORT_UTC_OFFSET}`);
  const end = new Date(`${to}T00:00:00${REPORT_UTC_OFFSET}`);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
    throw new Error("Pick a valid date range.");
  }
  if (end < start) throw new Error("The end date is before the start date.");
  end.setUTCDate(end.getUTCDate() + 1);
  if (end.getTime() - start.getTime() > MAX_RANGE_DAYS * 86_400_000) {
    throw new Error(`Pick at most ${MAX_RANGE_DAYS} days.`);
  }
  return [start.toISOString(), end.toISOString()];
}

export async function usdToBdt(): Promise<number> {
  const { rows } = await sql<{ value: { value?: unknown } | null }>(
    `select value from public.platform_settings where key = $1 limit 1`,
    [RATE_KEY],
  );
  const rate = Number(rows[0]?.value?.value);
  return Number.isFinite(rate) && rate > 0 ? rate : DEFAULT_USD_TO_BDT;
}

export async function setUsdToBdt(rate: number, userId: string): Promise<void> {
  await sql(
    `insert into public.platform_settings (key, value, is_secret, updated_by, updated_at)
     values ($1, $2, false, $3, now())
     on conflict (key) do update set value = excluded.value, updated_by = excluded.updated_by,
       updated_at = now()`,
    [RATE_KEY, JSON.stringify({ value: String(rate) }), userId],
  );
}

// [BYOK · Ahasanul] The admin switch read by byok/access.server.ts.
const ENFORCE_KEY = "ai_enforce_token_limits";

export async function tokenEnforcement(): Promise<boolean> {
  const { rows } = await sql<{ value: { value?: unknown } | null }>(
    `select value from public.platform_settings where key = $1 limit 1`,
    [ENFORCE_KEY],
  );
  return String(rows[0]?.value?.value ?? "false") === "true";
}

export async function setTokenEnforcement(enabled: boolean, userId: string): Promise<void> {
  await sql(
    `insert into public.platform_settings (key, value, is_secret, updated_by, updated_at)
     values ($1, $2, false, $3, now())
     on conflict (key) do update set value = excluded.value, updated_by = excluded.updated_by,
       updated_at = now()`,
    [ENFORCE_KEY, JSON.stringify({ value: String(enabled) }), userId],
  );
}

export async function setConnectionOwner(integrationId: string, userId: string): Promise<void> {
  // Only someone in the connection's own workspace can be its owner.
  const { rows } = await sql<{ ok: number }>(
    `select 1 as ok from public.integrations i
     join public.workspace_members m on m.workspace_id = i.workspace_id
     where i.id = $1 and m.user_id = $2 limit 1`,
    [integrationId, userId],
  );
  if (!rows[0]) throw new Error("That user isn't a member of this connection's workspace.");
  await sql(
    `insert into public.ai_usage_owners (integration_id, user_id, updated_at)
     values ($1, $2, now())
     on conflict (integration_id) do update set user_id = excluded.user_id, updated_at = now()`,
    [integrationId, userId],
  );
}

type Grouped = {
  billed: string | null;
  integration_id: string | null;
  model: string;
  feature: UsageFeature;
  calls: string;
  input_tokens: string;
  output_tokens: string;
  cost_usd: string;
  unpriced: string;
  free_tokens: string;
  own_key_tokens: string;
};

// Who pays for each row: the person who ran it, else the owner set for its
// connection, else whoever connected the Page. A row whose Page is gone
// (disconnected, so integration_id was cleared) goes to its workspace's owner.
// Columns are listed so cost_usd can be what we bill: [BYOK · Ahasanul]
// replies on a workspace's own key cost us nothing (raw_cost_usd keeps the
// provider's estimate for the workspace to see).
export const BILLED_ROWS = `
  select a.id, a.created_at, a.workspace_id, a.user_id, a.integration_id, a.feature,
    a.model, a.route, a.input_tokens, a.output_tokens, a.cost_source,
    case when a.cost_source = 'own_key' then 0 else a.cost_usd end as cost_usd,
    a.cost_usd as raw_cost_usd,
    coalesce(
      a.user_id,
      o.user_id,
      case when i.metadata->>'connected_by' ~* '^[0-9a-f]{8}-([0-9a-f]{4}-){3}[0-9a-f]{12}$'
           then (i.metadata->>'connected_by')::uuid end,
      case when a.integration_id is null then w.owner_id end
    ) as billed
  from public.ai_usage a
  left join public.ai_usage_owners o on o.integration_id = a.integration_id
  left join public.integrations i on i.id = a.integration_id
  left join public.workspaces w on w.id = a.workspace_id
  where a.created_at >= $1 and a.created_at < $2`;

export type Person = { id: string; email: string | null; name: string | null };

export async function people(ids: string[]): Promise<Map<string, Person>> {
  if (ids.length === 0) return new Map();
  const { rows } = await sql<Person>(
    `select id, email,
       coalesce(raw_user_meta_data->>'full_name', raw_user_meta_data->>'name') as name
     from auth.users where id = any($1::uuid[])`,
    [ids],
  );
  return new Map(rows.map((r) => [r.id, r]));
}

/** Folds grouped rows into one entry per billed user, biggest spend first. */
export function foldUsers(rows: Grouped[], names: Map<string, Person>): UserUsage[] {
  const byUser = new Map<string, UserUsage>();
  for (const r of rows) {
    // Usage on a connection with no owner is listed under "unowned" instead.
    if (!r.billed && r.integration_id) continue;
    const key = r.billed ?? "";
    const person = r.billed ? names.get(r.billed) : undefined;
    const u =
      byUser.get(key) ??
      ({
        user_id: r.billed,
        name: person?.name ?? null,
        email: person?.email ?? null,
        calls: 0,
        input_tokens: 0,
        output_tokens: 0,
        cost_usd: 0,
        unpriced_calls: 0,
        free_tokens: 0,
        own_key_tokens: 0,
        models: [],
        features: [],
      } satisfies UserUsage);
    const calls = Number(r.calls);
    const input = Number(r.input_tokens);
    const output = Number(r.output_tokens);
    const cost = Number(r.cost_usd);
    u.calls += calls;
    u.input_tokens += input;
    u.output_tokens += output;
    u.cost_usd += cost;
    u.unpriced_calls += Number(r.unpriced);
    u.free_tokens += Number(r.free_tokens ?? 0);
    u.own_key_tokens += Number(r.own_key_tokens ?? 0);

    const m = u.models.find((x) => x.model === r.model);
    if (m) {
      m.calls += calls;
      m.input_tokens += input;
      m.output_tokens += output;
      m.cost_usd += cost;
    } else {
      u.models.push({
        model: r.model,
        calls,
        input_tokens: input,
        output_tokens: output,
        cost_usd: cost,
      });
    }
    const f = u.features.find((x) => x.feature === r.feature);
    if (f) {
      f.calls += calls;
      f.cost_usd += cost;
    } else {
      u.features.push({ feature: r.feature, calls, cost_usd: cost });
    }
    byUser.set(key, u);
  }
  const users = [...byUser.values()];
  for (const u of users) {
    u.models.sort((a, b) => b.cost_usd - a.cost_usd || b.calls - a.calls);
    u.features.sort((a, b) => b.cost_usd - a.cost_usd || b.calls - a.calls);
  }
  return users.sort((a, b) => b.cost_usd - a.cost_usd || b.calls - a.calls);
}

async function unownedConnections(rows: Grouped[]): Promise<UnownedConnection[]> {
  const totals = new Map<string, { calls: number; cost: number }>();
  for (const r of rows) {
    if (r.billed || !r.integration_id) continue;
    const t = totals.get(r.integration_id) ?? { calls: 0, cost: 0 };
    t.calls += Number(r.calls);
    t.cost += Number(r.cost_usd);
    totals.set(r.integration_id, t);
  }
  if (totals.size === 0) return [];

  const ids = [...totals.keys()];
  const { rows: conns } = await sql<{
    id: string;
    workspace_id: string | null;
    workspace_name: string | null;
    provider: string;
    name: string | null;
  }>(
    `select i.id, i.workspace_id, w.name as workspace_name, i.provider,
       coalesce(i.metadata->>'display_name', i.external_account_id) as name
     from public.integrations i
     left join public.workspaces w on w.id = i.workspace_id
     where i.id = any($1::uuid[])`,
    [ids],
  );
  const workspaceIds = [...new Set(conns.map((c) => c.workspace_id).filter(Boolean))] as string[];
  const { rows: members } = workspaceIds.length
    ? await sql<{
        workspace_id: string;
        user_id: string;
        email: string | null;
        name: string | null;
      }>(
        `select m.workspace_id, m.user_id, u.email,
           coalesce(u.raw_user_meta_data->>'full_name', u.raw_user_meta_data->>'name') as name
         from public.workspace_members m
         join auth.users u on u.id = m.user_id
         where m.workspace_id = any($1::uuid[])
         order by u.email`,
        [workspaceIds],
      )
    : { rows: [] };

  return conns
    .map((c) => ({
      integration_id: c.id,
      workspace_id: c.workspace_id,
      workspace_name: c.workspace_name,
      provider: c.provider,
      name: c.name,
      calls: totals.get(c.id)?.calls ?? 0,
      cost_usd: totals.get(c.id)?.cost ?? 0,
      members: members
        .filter((m) => m.workspace_id === c.workspace_id)
        .map((m) => ({ user_id: m.user_id, name: m.name, email: m.email })),
    }))
    .sort((a, b) => b.cost_usd - a.cost_usd || b.calls - a.calls);
}

export async function usageReport(from: string, to: string): Promise<UsageReport> {
  const [start, end] = rangeBounds(from, to);
  const { rows } = await sql<Grouped>(
    `with billed_rows as (${BILLED_ROWS})
     select billed, case when billed is null then integration_id end as integration_id,
       model, feature,
       count(*) as calls,
       coalesce(sum(input_tokens), 0) as input_tokens,
       coalesce(sum(output_tokens), 0) as output_tokens,
       coalesce(sum(cost_usd), 0) as cost_usd,
       count(*) filter (where cost_usd is null) as unpriced,
       coalesce(sum(input_tokens + output_tokens) filter (where route = 'local'), 0) as free_tokens,
       coalesce(sum(input_tokens + output_tokens) filter (where cost_source = 'own_key'), 0)
         as own_key_tokens
     from billed_rows
     group by 1, 2, model, feature`,
    [start, end],
  );
  const billedIds = [...new Set(rows.map((r) => r.billed).filter(Boolean))] as string[];
  const [names, unowned, rate, enforced] = await Promise.all([
    people(billedIds),
    unownedConnections(rows),
    usdToBdt(),
    tokenEnforcement(),
  ]);
  const users = foldUsers(rows, names);
  return {
    from,
    to,
    users,
    unowned,
    usd_to_bdt: rate,
    enforce_token_limits: enforced,
    total: {
      calls: rows.reduce((n, r) => n + Number(r.calls), 0),
      cost_usd: rows.reduce((n, r) => n + Number(r.cost_usd), 0),
    },
  };
}
