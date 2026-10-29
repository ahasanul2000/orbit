-- Migration: Add role_title, permissions, and assigned_channels to workspace_members
-- Allows workspace owners to configure custom role names, granular module permissions,
-- and channel-level assignments for helper/staff users.

ALTER TABLE public.workspace_members 
ADD COLUMN IF NOT EXISTS role_title text DEFAULT 'Member',
ADD COLUMN IF NOT EXISTS permissions jsonb DEFAULT '{}'::jsonb,
ADD COLUMN IF NOT EXISTS assigned_channels jsonb DEFAULT '[]'::jsonb;

-- Index for fast lookup of workspace activities in Users Activities page
CREATE INDEX IF NOT EXISTS idx_audit_logs_workspace_created_at 
ON public.audit_logs (workspace_id, created_at DESC);

-- Ensure existing owners have 'Owner' as their role_title
UPDATE public.workspace_members 
SET role_title = 'Owner' 
WHERE role = 'owner' AND (role_title IS NULL OR role_title = 'Member');


