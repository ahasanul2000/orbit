GRANT EXECUTE ON FUNCTION public.workspace_role(uuid, uuid) TO authenticated, anon;
GRANT EXECUTE ON FUNCTION public.is_workspace_member(uuid, uuid) TO authenticated, anon;
GRANT EXECUTE ON FUNCTION public.shares_workspace_with(uuid, uuid) TO authenticated, anon;
GRANT EXECUTE ON FUNCTION public.is_platform_admin(uuid, public.platform_role) TO authenticated, anon;