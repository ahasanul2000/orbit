-- Add brand_color and custom_domain to workspaces for branding customization
ALTER TABLE workspaces ADD COLUMN IF NOT EXISTS brand_color text DEFAULT '#4F46E5';
ALTER TABLE workspaces ADD COLUMN IF NOT EXISTS custom_domain text;
