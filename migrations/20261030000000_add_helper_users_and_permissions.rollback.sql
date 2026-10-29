-- Rollback: Remove role_title, permissions, and assigned_channels from workspace_members
DROP INDEX IF EXISTS public.idx_audit_logs_workspace_created_at;

ALTER TABLE public.workspace_members 
DROP COLUMN IF EXISTS assigned_channels,
DROP COLUMN IF EXISTS permissions,
DROP COLUMN IF EXISTS role_title;

