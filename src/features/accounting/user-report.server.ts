// [ACCOUNTING · Ahasanul] The workspace Accounting page: a user's own AI cost
// in this workspace, and for owners and admins, every member's. "Who pays"
// is the same rule as the platform report (BILLED_ROWS): the person who ran
// it, else the owner of the Page it answered on.
//
// Everything leaves here in taka. The page never sees dollars.

import { sql } from "@/lib/db.server";
import { isPlatformAdmin } from "@/features/users/access.server"; // [ADMIN-WORKSPACE · Ahasanul]

import { getAiAccess } from "@/features/byok/access.server";

import { BILLED_ROWS, people, rangeBounds, usdToBdt } from "./report.server";
import type { UsageFeature } from "./types";
import {
  roundTaka,
  type MyUsage,
  type TeamUsage,
  type UsageLine,
  type UsageSource,
} from "./user-types";

/** SQL for where a reply's AI came from. */
const SOURCE_SQL = `case when b.cost_source = 'own_key' then 'own_key'
  when b.route = 'local' then 'free' else 'orbit' end`;

const TEAM_ROLES = new Set(["owner", "admin"]);

/** The caller's role in the workspace; throws when they aren't a member. */
export async function workspaceRole(userId: string, workspaceId: string): Promise<string> {
  const { rows } = await sql<{ role: string }>(
    `select role::text as role from public.workspace_members
     where workspace_id = $1 and user_id = $2 limit 1`,
    [workspaceId, userId],
  );
  // [ADMIN-WORKSPACE · Ahasanul] the Super Admin inside the account works as its owner
  if (!rows[0] && (await isPlatformAdmin(userId))) return "owner";
  if (!rows[0]) throw new Error("You don't have access to this workspace.");
  return rows[0].role;
}

/** A query over the usage billed in this workspace between the dates, as
 *  `billed_rows`. $1/$2 are the range, $3 the workspace; the select adds the
 *  rest (here always `billed = $4`, the person). */
const inWorkspace = (select: string) =>
  `with billed_rows as (${BILLED_ROWS} and a.workspace_id = $3) ${select}`;

type Sums = { calls: string; input_tokens: string; output_tokens: string; cost_usd: string };

/** The filters on the list of replies. `connection` is a Page's id, or "own"
 *  for the person's own use (no Page). `day` is "2026-10-12", Bangladesh time. */
export type LineFilter = {
  feature?: UsageFeature | null;
  connection?: string | null;
  day?: string | null;
};

/** SQL conditions for a filter, numbering its parameters from `next`. */
export function lineConditions(
  filter: LineFilter | undefined,
  next: number,
): { sql: string; params: unknown[] } {
  const parts: string[] = [];
  const params: unknown[] = [];
  if (filter?.feature) {
    params.push(filter.feature);
    parts.push(`b.feature = $${next + params.length - 1}`);
  }
  if (filter?.connection === "own") {
    parts.push("b.integration_id is null");
  } else if (filter?.connection) {
    params.push(filter.connection);
    parts.push(`b.integration_id = $${next + params.length - 1}`);
  }
  if (filter?.day) {
    params.push(filter.day);
    parts.push(
      `to_char(b.created_at at time zone 'Asia/Dhaka', 'YYYY-MM-DD') = $${next + params.length - 1}`,
    );
  }
  return { sql: parts.map((p) => ` and ${p}`).join(""), params };
}

export async function myUsage(params: {
  workspaceId: string;
  viewerId: string;
  /** Someone else's, for owners and admins; defaults to the viewer. */
  userId?: string | null;
  from: string;
  to: string;
  page: number;
  pageSize: number;
  /** Narrows the list of replies and its totals; the summaries stay whole. */
  filter?: LineFilter;
}): Promise<MyUsage> {
  const role = await workspaceRole(params.viewerId, params.workspaceId);
  const canSeeTeam = TEAM_ROLES.has(role);
  const target = params.userId ?? params.viewerId;
  if (target !== params.viewerId && !canSeeTeam) {
    throw new Error("Only workspace owners and admins can see other members' usage.");
  }

  const [start, end] = rangeBounds(params.from, params.to);
  const args = [start, end, params.workspaceId, target];
  const rate = await usdToBdt();
  const taka = (usd: string | number | null) => roundTaka(Number(usd ?? 0) * rate);

  const offset = (Math.max(1, params.page) - 1) * params.pageSize;
  const where = lineConditions(params.filter, 5);
  const limitAt = 5 + where.params.length;
  const [totals, features, connections, days, lines, lineSums, names, sources, access] =
    await Promise.all([
      sql<Sums & { unpriced: string }>(
        inWorkspace(
          `select count(*) as calls, coalesce(sum(input_tokens),0) as input_tokens,
           coalesce(sum(output_tokens),0) as output_tokens, coalesce(sum(cost_usd),0) as cost_usd,
           count(*) filter (where cost_usd is null) as unpriced
         from billed_rows where billed = $4`,
        ),
        args,
      ),
      sql<{ feature: UsageFeature; calls: string; cost_usd: string }>(
        inWorkspace(
          `select feature, count(*) as calls, coalesce(sum(cost_usd),0) as cost_usd
         from billed_rows where billed = $4 group by feature order by 3 desc`,
        ),
        args,
      ),
      sql<{
        integration_id: string | null;
        name: string | null;
        provider: string | null;
        calls: string;
        cost_usd: string;
      }>(
        inWorkspace(
          `select b.integration_id,
           coalesce(i.metadata->>'display_name', i.external_account_id) as name,
           i.provider::text as provider,
           count(*) as calls, coalesce(sum(b.cost_usd),0) as cost_usd
         from billed_rows b left join public.integrations i on i.id = b.integration_id
         where b.billed = $4 group by 1, 2, 3 order by 5 desc`,
        ),
        args,
      ),
      sql<{ day: string; calls: string; cost_usd: string }>(
        inWorkspace(
          `select to_char(created_at at time zone 'Asia/Dhaka', 'YYYY-MM-DD') as day,
           count(*) as calls, coalesce(sum(cost_usd),0) as cost_usd
         from billed_rows where billed = $4 group by 1 order by 1`,
        ),
        args,
      ),
      sql<{
        id: string;
        created_at: Date;
        feature: UsageFeature;
        connection: string | null;
        provider: string | null;
        input_tokens: number;
        output_tokens: number;
        cost_usd: string | null;
        source: UsageSource;
      }>(
        inWorkspace(
          `select b.id, b.created_at, b.feature,
           coalesce(i.metadata->>'display_name', i.external_account_id) as connection,
           i.provider::text as provider, b.input_tokens, b.output_tokens, b.cost_usd,
           ${SOURCE_SQL} as source
         from billed_rows b left join public.integrations i on i.id = b.integration_id
         where b.billed = $4${where.sql}
         order by b.created_at desc limit $${limitAt} offset $${limitAt + 1}`,
        ),
        [...args, ...where.params, params.pageSize, offset],
      ),
      sql<Sums>(
        inWorkspace(
          `select count(*) as calls, coalesce(sum(b.input_tokens),0) as input_tokens,
           coalesce(sum(b.output_tokens),0) as output_tokens, coalesce(sum(b.cost_usd),0) as cost_usd
         from billed_rows b where b.billed = $4${where.sql}`,
        ),
        [...args, ...where.params],
      ),
      people([target]),
      sql<{
        source: UsageSource;
        calls: string;
        tokens: string;
        cost_usd: string;
        raw_cost_usd: string;
      }>(
        inWorkspace(
          `select ${SOURCE_SQL} as source, count(*) as calls,
           coalesce(sum(b.input_tokens + b.output_tokens),0) as tokens,
           coalesce(sum(b.cost_usd),0) as cost_usd, coalesce(sum(b.raw_cost_usd),0) as raw_cost_usd
         from billed_rows b where b.billed = $4 group by 1 order by 2 desc`,
        ),
        args,
      ),
      // The plan meter is the workspace's, shown on the viewer's own page.
      target === params.viewerId ? getAiAccess(params.workspaceId) : Promise.resolve(null),
    ]);

  const t = totals.rows[0];
  const person = names.get(target);
  return {
    from: params.from,
    to: params.to,
    user: { id: target, name: person?.name ?? null, email: person?.email ?? null },
    can_see_team: canSeeTeam,
    total: {
      calls: Number(t?.calls ?? 0),
      input_tokens: Number(t?.input_tokens ?? 0),
      output_tokens: Number(t?.output_tokens ?? 0),
      cost_bdt: taka(t?.cost_usd ?? 0),
      unpriced_calls: Number(t?.unpriced ?? 0),
    },
    by_feature: features.rows.map((r) => ({
      feature: r.feature,
      calls: Number(r.calls),
      cost_bdt: taka(r.cost_usd),
    })),
    by_source: sources.rows.map((r) => ({
      source: r.source,
      calls: Number(r.calls),
      tokens: Number(r.tokens),
      cost_bdt: taka(r.cost_usd),
      provider_estimate_bdt: r.source === "own_key" ? taka(r.raw_cost_usd) : 0,
    })),
    plan_tokens: access
      ? { used: access.tokens_used, limit: access.tokens_limit, enforced: access.enforced }
      : null,
    by_connection: connections.rows.map((r) => ({
      integration_id: r.integration_id,
      name: r.name,
      provider: r.provider,
      calls: Number(r.calls),
      cost_bdt: taka(r.cost_usd),
    })),
    by_day: days.rows.map((r) => ({
      day: r.day,
      calls: Number(r.calls),
      cost_bdt: taka(r.cost_usd),
    })),
    lines: lines.rows.map((r): UsageLine => ({
      id: r.id,
      created_at: new Date(r.created_at).toISOString(),
      feature: r.feature,
      connection: r.connection,
      provider: r.provider,
      input_tokens: Number(r.input_tokens),
      output_tokens: Number(r.output_tokens),
      cost_bdt: r.cost_usd === null ? null : taka(r.cost_usd),
      source: r.source,
    })),
    lines_total: Number(lineSums.rows[0]?.calls ?? 0),
    lines_sum: {
      calls: Number(lineSums.rows[0]?.calls ?? 0),
      input_tokens: Number(lineSums.rows[0]?.input_tokens ?? 0),
      output_tokens: Number(lineSums.rows[0]?.output_tokens ?? 0),
      cost_bdt: taka(lineSums.rows[0]?.cost_usd ?? 0),
    },
    page: Math.max(1, params.page),
    page_size: params.pageSize,
  };
}

export async function teamUsage(params: {
  workspaceId: string;
  viewerId: string;
  from: string;
  to: string;
}): Promise<TeamUsage> {
  const role = await workspaceRole(params.viewerId, params.workspaceId);
  if (!TEAM_ROLES.has(role)) {
    throw new Error("Only workspace owners and admins can see the team's usage.");
  }
  const [start, end] = rangeBounds(params.from, params.to);
  const rate = await usdToBdt();

  const [usage, members] = await Promise.all([
    sql<Sums & { billed: string }>(
      inWorkspace(`select billed, count(*) as calls, coalesce(sum(input_tokens),0) as input_tokens,
         coalesce(sum(output_tokens),0) as output_tokens, coalesce(sum(cost_usd),0) as cost_usd
       from billed_rows where billed is not null group by billed`),
      [start, end, params.workspaceId],
    ),
    sql<{ user_id: string; role: string }>(
      `select user_id, role::text as role from public.workspace_members where workspace_id = $1`,
      [params.workspaceId],
    ),
  ]);

  const byUser = new Map(usage.rows.map((r) => [r.billed, r]));
  const roles = new Map(members.rows.map((m) => [m.user_id, m.role]));
  // Every member, even with no usage; and anyone billed here who has left.
  const ids = [...new Set([...roles.keys(), ...byUser.keys()])];
  const names = await people(ids);

  const list = ids
    .map((id) => {
      const u = byUser.get(id);
      return {
        user_id: id,
        name: names.get(id)?.name ?? null,
        email: names.get(id)?.email ?? null,
        role: roles.get(id) ?? null,
        calls: Number(u?.calls ?? 0),
        input_tokens: Number(u?.input_tokens ?? 0),
        output_tokens: Number(u?.output_tokens ?? 0),
        cost_bdt: roundTaka(Number(u?.cost_usd ?? 0) * rate),
      };
    })
    .sort((a, b) => b.cost_bdt - a.cost_bdt || b.calls - a.calls);

  return {
    from: params.from,
    to: params.to,
    members: list,
    total: {
      calls: list.reduce((n, m) => n + m.calls, 0),
      cost_bdt: roundTaka(list.reduce((n, m) => n + m.cost_bdt, 0)),
    },
  };
}
