-- Migration: Order management (Orders page, orders from the inbox, status messages)
-- File: migrations/20261114010000_add_order_management.sql
-- [ORDERS · Ahasanul]  Undo: 20261114010000_add_order_management.rollback.sql
--
-- public.orders already exists (Analytics reads its total and status). Its
-- columns stay exactly as they are; this only adds new ones, all optional or
-- with a default, so anything already reading or writing orders keeps working.

-- 1. Orders: the customer, delivery and where the order came from.
ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS conversation_id uuid REFERENCES public.conversations(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS integration_id uuid REFERENCES public.integrations(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS customer_name text,
  ADD COLUMN IF NOT EXISTS phone text,
  ADD COLUMN IF NOT EXISTS address text,
  ADD COLUMN IF NOT EXISTS delivery_charge numeric(14, 2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS notes text,
  ADD COLUMN IF NOT EXISTS language text NOT NULL DEFAULT 'bn',
  ADD COLUMN IF NOT EXISTS notify_customer boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS created_by uuid,
  ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();

CREATE UNIQUE INDEX IF NOT EXISTS orders_workspace_number_key
  ON public.orders (workspace_id, order_number);
CREATE INDEX IF NOT EXISTS orders_workspace_created_idx
  ON public.orders (workspace_id, created_at DESC);
CREATE INDEX IF NOT EXISTS orders_conversation_idx
  ON public.orders (conversation_id);

-- 2. Everything that happened to an order: created, status changes, and each
--    message to the customer (sent, failed, or skipped and why).
CREATE TABLE IF NOT EXISTS public.order_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  order_id uuid NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  kind text NOT NULL,              -- 'created' | 'status' | 'message' | 'edited'
  status text,                     -- the order's status this is about
  body text,                       -- the message text, for kind = 'message'
  delivery text,                   -- 'sent' | 'failed' | 'skipped'
  detail text,                     -- why it failed or was skipped
  actor_id uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS order_events_order_idx
  ON public.order_events (order_id, created_at);

-- 3. The message for each status, in Bangla and English, with on/off. No row
--    means the built-in default text, switched on.
CREATE TABLE IF NOT EXISTS public.order_message_templates (
  workspace_id uuid NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  status text NOT NULL,
  body_bn text NOT NULL,
  body_en text NOT NULL,
  is_enabled boolean NOT NULL DEFAULT true,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (workspace_id, status)
);
