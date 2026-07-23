import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const uuid = z.string().uuid();

async function assertAdmin(supabase: any, workspaceId: string, userId: string) {
  const { data: m } = await supabase
    .from("workspace_members")
    .select("role")
    .eq("workspace_id", workspaceId)
    .eq("user_id", userId)
    .maybeSingle();
  if (!m || !["owner", "admin"].includes(m.role)) {
    throw new Error("Only workspace owners/admins can edit branding");
  }
}

export const getWorkspaceBranding = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: { workspaceId: string }) => z.object({ workspaceId: uuid }).parse(i))
  .handler(async ({ data, context }) => {
    const { data: row, error } = await context.supabase
      .from("workspaces")
      .select(
        "id, name, company_legal_name, mailing_address_line1, mailing_address_line2, mailing_city, mailing_state, mailing_postal_code, mailing_country" as never,
      )
      .eq("id", data.workspaceId)
      .maybeSingle();
    if (error) throw new Error(error.message);
    return row;
  });

export const updateWorkspaceBranding = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) =>
    z
      .object({
        workspaceId: uuid,
        company_legal_name: z.string().trim().max(200).optional().or(z.literal("")),
        mailing_address_line1: z.string().trim().max(200).optional().or(z.literal("")),
        mailing_address_line2: z.string().trim().max(200).optional().or(z.literal("")),
        mailing_city: z.string().trim().max(100).optional().or(z.literal("")),
        mailing_state: z.string().trim().max(100).optional().or(z.literal("")),
        mailing_postal_code: z.string().trim().max(30).optional().or(z.literal("")),
        mailing_country: z.string().trim().max(100).optional().or(z.literal("")),
      })
      .parse(i),
  )
  .handler(async ({ data, context }) => {
    await assertAdmin(context.supabase, data.workspaceId, context.userId);
    const patch: Record<string, string | null> = {};
    for (const k of [
      "company_legal_name",
      "mailing_address_line1",
      "mailing_address_line2",
      "mailing_city",
      "mailing_state",
      "mailing_postal_code",
      "mailing_country",
    ] as const) {
      patch[k] = (data[k] ?? "").toString().trim() || null;
    }
    const { data: row, error } = await context.supabase
      .from("workspaces")
      .update(patch as never)
      .eq("id", data.workspaceId)
      .select()
      .single();
    if (error) throw new Error(error.message);
    return row;
  });
