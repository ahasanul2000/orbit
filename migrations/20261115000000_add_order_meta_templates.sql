-- Migration: Order messages after 24 hours — Meta utility templates per Facebook Page
-- File: migrations/20261115000000_add_order_meta_templates.sql
-- [ORDERS · Ahasanul]  Undo: 20261115000000_add_order_meta_templates.rollback.sql
--
-- Each Facebook Page gets its own copy of the order message templates at Meta
-- (English only). Meta approves or rejects each one; an approved one is used
-- to message the customer when more than 24 hours have passed since their last
-- message. New table only; nothing existing changes.

CREATE TABLE IF NOT EXISTS public.order_meta_templates (
  integration_id uuid NOT NULL REFERENCES public.integrations(id) ON DELETE CASCADE,
  status text NOT NULL,                 -- the order status this template is for
  workspace_id uuid NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  meta_name text NOT NULL,              -- the template's name at Meta
  meta_id text,
  meta_status text NOT NULL,            -- 'PENDING' | 'APPROVED' | 'REJECTED' | 'ERROR' (or Meta's own word)
  reason text,                          -- why it was rejected or failed
  body text NOT NULL,                   -- the text sent to Meta, with {{name}} style fields
  params text[] NOT NULL DEFAULT '{}',  -- the fields it uses, in order
  submitted_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (integration_id, status)
);
CREATE INDEX IF NOT EXISTS order_meta_templates_workspace_idx
  ON public.order_meta_templates (workspace_id);
