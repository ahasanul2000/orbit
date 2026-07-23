
REVOKE EXECUTE ON FUNCTION public.is_platform_admin(uuid, public.platform_role) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.claim_super_admin() FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.grant_platform_admin(uuid, public.platform_role) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.revoke_platform_admin(uuid, public.platform_role) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.admin_platform_stats() FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.admin_list_workspaces(int, int, text) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.admin_list_users(int, int, text) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.admin_list_subscriptions(int, int) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.admin_platform_admins() FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.is_platform_admin(uuid, public.platform_role) TO authenticated;
GRANT EXECUTE ON FUNCTION public.claim_super_admin() TO authenticated;
GRANT EXECUTE ON FUNCTION public.grant_platform_admin(uuid, public.platform_role) TO authenticated;
GRANT EXECUTE ON FUNCTION public.revoke_platform_admin(uuid, public.platform_role) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_platform_stats() TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_list_workspaces(int, int, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_list_users(int, int, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_list_subscriptions(int, int) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_platform_admins() TO authenticated;
