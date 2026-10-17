// [ACCOUNTING · Ahasanul] Records every AI reply: who it was for, the model that
// actually answered, its tokens and its cost (see the migration for who is
// billed). aiChat() hands each successful response to observeUsage(), which
// reads the usage without disturbing the caller: a plain reply is read from a
// clone, a streamed one from a copy of the stream.
//
// Recording must never break a reply. Everything here swallows its own
// errors, and if the ai_usage table isn't there yet (migration not run) it
// stops trying for a while instead of logging on every message.

import { sql } from "@/lib/db.server";

import { priceOf } from "./pricing.server";
import type { AiUsageContext, UsageFeature } from "./types";

export type Route = "openrouter" | "direct" | "local";

export type ObservedCall = AiUsageContext & {
  /** The model asked, named the OpenRouter way (vendor/model) or ollama/<name>. */
  model: string;
  route: Route;
  /** [BYOK · Ahasanul] Answered on the workspace's own key: the provider bills
   *  them, so the cost is recorded as an estimate and never billed by us. */
  ownKey?: boolean;
};

export type Usage = {
  input: number;
  output: number;
  /** Dollars, when the gateway said (OpenRouter does). */
  cost: number | null;
  /** The model that answered, when the response names it (openrouter/auto picks one). */
  model: string | null;
};

type UsageJson = {
  model?: unknown;
  usage?: {
    prompt_tokens?: unknown;
    completion_tokens?: unknown;
    input_tokens?: unknown;
    output_tokens?: unknown;
    cost?: unknown;
  } | null;
};

const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null);

/** Usage from an OpenAI-style response body or stream chunk. */
export function usageFromJson(json: UsageJson | null | undefined): Usage | null {
  const u = json?.usage;
  if (!u) return null;
  const input = num(u.prompt_tokens) ?? num(u.input_tokens) ?? 0;
  const output = num(u.completion_tokens) ?? num(u.output_tokens) ?? 0;
  return {
    input,
    output,
    cost: num(u.cost),
    model: typeof json?.model === "string" ? json.model : null,
  };
}

/** The last usage in a server-sent-events stream: providers send it with the
 *  final chunk. */
export function usageFromSse(text: string): Usage | null {
  let found: Usage | null = null;
  for (const line of text.split("\n")) {
    const data = line.startsWith("data:") ? line.slice(5).trim() : "";
    if (!data || data === "[DONE]") continue;
    try {
      const usage = usageFromJson(JSON.parse(data) as UsageJson);
      if (usage) found = usage;
    } catch {
      // A partial or non-JSON line; skip it.
    }
  }
  return found;
}

let pausedUntil = 0;

/** Writes one row. Never throws. */
export async function recordUsage(call: ObservedCall, usage: Usage | null): Promise<void> {
  if (Date.now() < pausedUntil) return;
  try {
    const model = usage?.model && call.route === "openrouter" ? usage.model : call.model;
    const input = Math.max(0, Math.round(usage?.input ?? 0));
    const output = Math.max(0, Math.round(usage?.output ?? 0));

    let cost: number | null = null;
    let source = "unknown";
    if (call.route === "local") {
      cost = 0;
      source = "free";
    } else if (call.ownKey) {
      cost = usage?.cost ?? null;
      if (cost === null && usage) {
        const price = await priceOf(model);
        if (price) cost = input * price.input + output * price.output;
      }
      source = "own_key";
    } else if (usage?.cost !== null && usage?.cost !== undefined) {
      cost = usage.cost;
      source = "openrouter";
    } else if (usage) {
      const price = await priceOf(model);
      if (price) {
        cost = input * price.input + output * price.output;
        source = "price_list";
      }
    }

    await sql(
      `insert into public.ai_usage
         (workspace_id, user_id, integration_id, feature, model, route,
          input_tokens, output_tokens, cost_usd, cost_source)
       values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
      [
        call.workspaceId ?? null,
        call.userId ?? null,
        call.integrationId ?? null,
        (call.feature ?? "other") satisfies UsageFeature,
        model,
        call.route,
        input,
        output,
        cost,
        source,
      ],
    );
  } catch (error) {
    const code = (error as { code?: string })?.code;
    // 42P01: the table doesn't exist yet. Try again in ten minutes.
    if (code === "42P01") pausedUntil = Date.now() + 10 * 60 * 1000;
    console.error("[accounting] couldn't record usage", code ?? String(error).slice(0, 120));
  }
}

/** Returns a response the caller can use exactly as before, and records its
 *  usage once it has been read. */
export function observeUsage(res: Response, call: ObservedCall): Response {
  try {
    if (!res.ok) return res;
    const streamed = (res.headers.get("content-type") ?? "").includes("text/event-stream");

    if (!streamed || !res.body) {
      void res
        .clone()
        .json()
        .then((json) => recordUsage(call, usageFromJson(json as UsageJson)))
        .catch(() => recordUsage(call, null));
      return res;
    }

    const [forCaller, forUs] = res.body.tee();
    void new Response(forUs)
      .text()
      .then((text) => recordUsage(call, usageFromSse(text)))
      .catch(() => recordUsage(call, null));
    return new Response(forCaller, {
      status: res.status,
      statusText: res.statusText,
      headers: res.headers,
    });
  } catch (error) {
    console.error("[accounting] couldn't observe a response", String(error).slice(0, 120));
    return res;
  }
}

/** For tests. */
export function resetRecorderForTest(): void {
  pausedUntil = 0;
}
