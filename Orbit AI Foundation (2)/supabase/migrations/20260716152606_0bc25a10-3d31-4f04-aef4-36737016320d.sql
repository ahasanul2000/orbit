WITH duplicate_groups AS (
  SELECT
    workspace_id,
    channel,
    external_thread_id,
    (array_agg(id ORDER BY last_message_at DESC, created_at DESC))[1] AS keep_id,
    array_remove(array_agg(id ORDER BY last_message_at DESC, created_at DESC), (array_agg(id ORDER BY last_message_at DESC, created_at DESC))[1]) AS remove_ids
  FROM public.conversations
  WHERE external_thread_id IS NOT NULL
  GROUP BY workspace_id, channel, external_thread_id
  HAVING count(*) > 1
), moved_messages AS (
  UPDATE public.messages m
  SET conversation_id = g.keep_id
  FROM duplicate_groups g
  WHERE m.conversation_id = ANY(g.remove_ids)
  RETURNING m.id
), merged_counts AS (
  SELECT
    g.keep_id,
    GREATEST(max(c.last_message_at), max(m.created_at)) AS last_message_at,
    sum(c.unread_count) AS unread_count
  FROM duplicate_groups g
  JOIN public.conversations c ON c.id = g.keep_id OR c.id = ANY(g.remove_ids)
  LEFT JOIN public.messages m ON m.conversation_id = g.keep_id OR m.conversation_id = ANY(g.remove_ids)
  GROUP BY g.keep_id
), updated_kept AS (
  UPDATE public.conversations c
  SET
    last_message_at = COALESCE(mc.last_message_at, c.last_message_at),
    unread_count = COALESCE(mc.unread_count, c.unread_count)
  FROM merged_counts mc
  WHERE c.id = mc.keep_id
  RETURNING c.id
)
DELETE FROM public.conversations c
USING duplicate_groups g
WHERE c.id = ANY(g.remove_ids);

CREATE UNIQUE INDEX IF NOT EXISTS conversations_workspace_channel_thread_unique
ON public.conversations (workspace_id, channel, external_thread_id)
WHERE external_thread_id IS NOT NULL;