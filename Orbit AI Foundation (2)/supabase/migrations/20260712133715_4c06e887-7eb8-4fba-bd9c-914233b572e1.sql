
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
declare
  ws_id uuid;
  ws_slug text;
  pipe_id uuid;
  display_name text;
  trial_plan_id uuid;
begin
  display_name := coalesce(new.raw_user_meta_data->>'full_name', split_part(new.email, '@', 1));

  insert into public.profiles (id, email, full_name, avatar_url)
  values (new.id, new.email, display_name, new.raw_user_meta_data->>'avatar_url')
  on conflict (id) do nothing;

  ws_slug := lower(regexp_replace(split_part(new.email, '@', 1), '[^a-z0-9]+', '-', 'g'))
             || '-' || substr(replace(new.id::text, '-', ''), 1, 6);

  insert into public.workspaces (name, slug, owner_id, plan)
  values (display_name || '''s Workspace', ws_slug, new.id, 'trial')
  returning id into ws_id;

  insert into public.workspace_members (workspace_id, user_id, role)
  values (ws_id, new.id, 'owner');

  select id into trial_plan_id from public.plans where code = 'trial' limit 1;
  if trial_plan_id is null then
    select id into trial_plan_id from public.plans order by sort_order asc nulls last limit 1;
  end if;

  insert into public.subscriptions (workspace_id, plan_id, plan, status, trial_ends_at, current_period_end)
  values (ws_id, trial_plan_id, 'trial', 'trialing', now() + interval '14 days', now() + interval '14 days');

  insert into public.pipelines (workspace_id, name, is_default)
  values (ws_id, 'Sales Pipeline', true) returning id into pipe_id;

  insert into public.pipeline_stages (pipeline_id, workspace_id, name, position, win_probability) values
    (pipe_id, ws_id, 'New', 0, 10),
    (pipe_id, ws_id, 'Qualified', 1, 25),
    (pipe_id, ws_id, 'Proposal', 2, 50),
    (pipe_id, ws_id, 'Negotiation', 3, 75),
    (pipe_id, ws_id, 'Won', 4, 100);

  insert into public.saved_replies (workspace_id, shortcut, body) values
    (ws_id, '/greet', 'Hi there! Thanks for reaching out to us. How can I help you today?'),
    (ws_id, '/pricing', 'You can find our current pricing on the Billing page. Happy to walk you through the best plan for your team.'),
    (ws_id, '/thanks', 'Thanks so much — really appreciate you taking the time. Let me know if anything else comes up!');

  return new;
end; $function$;
