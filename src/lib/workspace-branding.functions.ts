import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireOrbitAuth } from "@/integrations/orbit/auth-middleware";

const uuid = z.string().uuid();

async function assertAdmin(orbit: any, workspaceId: string, userId: string) {
  const { data: m } = await orbit
    .from("workspace_members")
    .select("role")
    .eq("workspace_id", workspaceId)
    .eq("user_id", userId)
    .maybeSingle();
  if (
    (!m || !["owner", "admin"].includes(m.role)) &&
    // [ADMIN-WORKSPACE · Ahasanul] the Super Admin inside the account works as its owner
    !(await (await import("@/features/users/access.server")).isPlatformAdmin(userId))
  ) {
    throw new Error("Only workspace owners/admins can edit branding");
  }
}

export const getWorkspaceBranding = createServerFn({ method: "GET" })
  .middleware([requireOrbitAuth])
  .inputValidator((i: { workspaceId: string }) => z.object({ workspaceId: uuid }).parse(i))
  .handler(async ({ data, context }) => {
    const { data: row, error } = await context.orbit
      .from("workspaces")
      .select(
        "id, name, logo_url, brand_color, custom_domain, company_legal_name, mailing_address_line1, mailing_address_line2, mailing_city, mailing_state, mailing_postal_code, mailing_country" as never,
      )
      .eq("id", data.workspaceId)
      .maybeSingle();
    if (error) throw new Error(error.message);
    return row;
  });

export const updateWorkspaceBranding = createServerFn({ method: "POST" })
  .middleware([requireOrbitAuth])
  .inputValidator((i) =>
    z
      .object({
        workspaceId: uuid,
        logo_url: z.string().nullable().optional(),
        brand_color: z.string().max(50).optional().or(z.literal("")),
        custom_domain: z.string().max(200).optional().or(z.literal("")),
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
    await assertAdmin(context.orbit, data.workspaceId, context.userId);
    const patch: Record<string, string | null> = {};
    if (data.logo_url !== undefined) {
      patch.logo_url = data.logo_url;
    }
    if (data.brand_color !== undefined) {
      patch.brand_color = data.brand_color.trim() || "#4F46E5";
    }
    if (data.custom_domain !== undefined) {
      patch.custom_domain = data.custom_domain.trim() || null;
    }
    for (const k of [
      "company_legal_name",
      "mailing_address_line1",
      "mailing_address_line2",
      "mailing_city",
      "mailing_state",
      "mailing_postal_code",
      "mailing_country",
    ] as const) {
      if (data[k] !== undefined) {
        patch[k] = (data[k] ?? "").toString().trim() || null;
      }
    }
    const { data: row, error } = await context.orbit
      .from("workspaces")
      .update(patch as never)
      .eq("id", data.workspaceId)
      .select()
      .single();
    if (error) throw new Error(error.message);
    return row;
  });

export const uploadWorkspaceLogo = createServerFn({ method: "POST" })
  .middleware([requireOrbitAuth])
  .inputValidator((i) =>
    z
      .object({
        workspaceId: uuid,
        dataUrl: z.string().startsWith("data:image/").max(8_000_000),
      })
      .parse(i),
  )
  .handler(async ({ data, context }) => {
    await assertAdmin(context.orbit, data.workspaceId, context.userId);
    const server = await import("./workspace-branding.server");
    const logoUrl = await server.saveWorkspaceLogo(data.workspaceId, data.dataUrl);

    const { data: row, error } = await context.orbit
      .from("workspaces")
      .update({ logo_url: logoUrl } as never)
      .eq("id", data.workspaceId)
      .select("id, logo_url")
      .single();

    if (error) throw new Error(error.message);
    return row;
  });

export const removeWorkspaceLogo = createServerFn({ method: "POST" })
  .middleware([requireOrbitAuth])
  .inputValidator((i) =>
    z
      .object({
        workspaceId: uuid,
      })
      .parse(i),
  )
  .handler(async ({ data, context }) => {
    await assertAdmin(context.orbit, data.workspaceId, context.userId);
    const { error } = await context.orbit
      .from("workspaces")
      .update({ logo_url: null } as never)
      .eq("id", data.workspaceId);

    if (error) throw new Error(error.message);
    return { success: true };
  });
