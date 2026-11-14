-- Rollback: Order management
-- File: migrations/20261114010000_add_order_management.rollback.sql
-- [ORDERS · Ahasanul]
--
-- Removes what 20261114010000_add_order_management.sql added. public.orders
-- itself and its original columns stay. Orders created with this feature keep
-- their number, total, status and items; their customer, delivery details,
-- history and the message templates are deleted.

DROP TABLE IF EXISTS public.order_message_templates;
DROP TABLE IF EXISTS public.order_events;

DROP INDEX IF EXISTS public.orders_conversation_idx;
DROP INDEX IF EXISTS public.orders_workspace_created_idx;
DROP INDEX IF EXISTS public.orders_workspace_number_key;

ALTER TABLE public.orders
  DROP COLUMN IF EXISTS updated_at,
  DROP COLUMN IF EXISTS created_by,
  DROP COLUMN IF EXISTS notify_customer,
  DROP COLUMN IF EXISTS language,
  DROP COLUMN IF EXISTS notes,
  DROP COLUMN IF EXISTS delivery_charge,
  DROP COLUMN IF EXISTS address,
  DROP COLUMN IF EXISTS phone,
  DROP COLUMN IF EXISTS customer_name,
  DROP COLUMN IF EXISTS integration_id,
  DROP COLUMN IF EXISTS conversation_id;
