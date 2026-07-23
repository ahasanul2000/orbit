DELETE FROM public.messages WHERE conversation_id IN (SELECT id FROM public.conversations WHERE integration_id='fd8020a8-6bb2-476f-bcaa-24cdc8c7c410');
DELETE FROM public.conversations WHERE integration_id='fd8020a8-6bb2-476f-bcaa-24cdc8c7c410';
UPDATE public.integrations
SET status='disconnected', external_account_id=NULL, credentials='{}'::jsonb, metadata='{}'::jsonb, connected_at=NULL, last_error=NULL
WHERE id='fd8020a8-6bb2-476f-bcaa-24cdc8c7c410';