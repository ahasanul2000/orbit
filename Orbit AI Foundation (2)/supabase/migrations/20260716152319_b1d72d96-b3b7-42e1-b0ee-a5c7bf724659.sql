CREATE OR REPLACE FUNCTION public.touch_conversation_on_message()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    UPDATE public.conversations
    SET
      last_message_at = COALESCE(NEW.created_at, now()),
      unread_count = CASE
        WHEN NEW.direction = 'inbound' THEN COALESCE(unread_count, 0) + 1
        ELSE COALESCE(unread_count, 0)
      END
    WHERE id = NEW.conversation_id
      AND workspace_id = NEW.workspace_id;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS touch_conversation_on_message ON public.messages;
CREATE TRIGGER touch_conversation_on_message
AFTER INSERT ON public.messages
FOR EACH ROW
EXECUTE FUNCTION public.touch_conversation_on_message();

UPDATE public.conversations c
SET last_message_at = latest.latest_at
FROM (
  SELECT conversation_id, max(created_at) AS latest_at
  FROM public.messages
  GROUP BY conversation_id
) latest
WHERE c.id = latest.conversation_id
  AND (c.last_message_at IS NULL OR c.last_message_at < latest.latest_at);

ALTER TABLE public.messages REPLICA IDENTITY FULL;
ALTER TABLE public.conversations REPLICA IDENTITY FULL;

DO $$
BEGIN
  BEGIN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.messages;
  EXCEPTION
    WHEN duplicate_object THEN NULL;
  END;

  BEGIN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.conversations;
  EXCEPTION
    WHEN duplicate_object THEN NULL;
  END;
END $$;