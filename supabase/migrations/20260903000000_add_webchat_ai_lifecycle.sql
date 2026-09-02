-- Explicit Web Chat lifecycle. Closing a conversation permanently disables AI
-- replies for that conversation; a visitor must start a new chat to continue.

alter table public.conversations
  add column if not exists ai_reply_enabled boolean not null default true,
  add column if not exists closed_at timestamptz null;

update public.conversations
set ai_reply_enabled = false,
    closed_at = coalesce(closed_at, last_message_at, created_at, now())
where channel = 'webchat'
  and status = 'resolved';

create or replace function public.sync_webchat_conversation_lifecycle()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if new.channel = 'webchat' and new.status = 'resolved' then
    new.ai_reply_enabled := false;
    new.closed_at := coalesce(new.closed_at, now());
  end if;
  return new;
end;
$$;

drop trigger if exists sync_webchat_conversation_lifecycle_trigger
  on public.conversations;

create trigger sync_webchat_conversation_lifecycle_trigger
before insert or update on public.conversations
for each row execute function public.sync_webchat_conversation_lifecycle();

-- The row lock makes the final open/closed check and AI message insert atomic.
create or replace function public.insert_webchat_ai_reply_if_enabled(
  _workspace_id uuid,
  _conversation_id uuid,
  _body text
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  reply_id uuid;
begin
  perform 1
  from public.conversations conversation
  where conversation.id = _conversation_id
    and conversation.workspace_id = _workspace_id
    and conversation.channel = 'webchat'
    and conversation.ai_reply_enabled = true
    and conversation.closed_at is null
  for update;

  if not found then
    return null;
  end if;

  insert into public.messages (
    workspace_id,
    conversation_id,
    direction,
    body,
    delivery_status,
    is_ai
  ) values (
    _workspace_id,
    _conversation_id,
    'outbound',
    _body,
    'sent',
    true
  )
  returning id into reply_id;

  update public.conversations
  set last_message_at = now()
  where id = _conversation_id;

  return reply_id;
end;
$$;

revoke all
on function public.insert_webchat_ai_reply_if_enabled(uuid, uuid, text)
from public, anon, authenticated;

grant execute
on function public.insert_webchat_ai_reply_if_enabled(uuid, uuid, text)
to service_role;
