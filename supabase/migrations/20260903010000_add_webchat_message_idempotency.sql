-- Prevent the same Web Chat client message from being inserted more than once.
-- Other channels and existing messages are unaffected because Web Chat IDs use
-- a dedicated prefix and older rows do not contain that prefix.

create unique index if not exists messages_webchat_client_message_uidx
  on public.messages (conversation_id, external_message_id)
  where external_message_id like 'webchat:%';
