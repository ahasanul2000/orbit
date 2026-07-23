
create table if not exists public.platform_settings (
  key text primary key,
  value jsonb not null default '{}'::jsonb,
  is_secret boolean not null default false,
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users(id) on delete set null
);

grant select, insert, update, delete on public.platform_settings to authenticated;
grant all on public.platform_settings to service_role;

alter table public.platform_settings enable row level security;

drop policy if exists "Super admins manage platform settings" on public.platform_settings;
create policy "Super admins manage platform settings"
  on public.platform_settings for all to authenticated
  using (exists (select 1 from public.platform_admins pa where pa.user_id = auth.uid() and pa.role = 'super_admin'))
  with check (exists (select 1 from public.platform_admins pa where pa.user_id = auth.uid() and pa.role = 'super_admin'));

create or replace function public.admin_get_platform_setting(_key text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v jsonb;
begin
  if not exists (select 1 from public.platform_admins where user_id = auth.uid()) then
    raise exception 'forbidden';
  end if;
  select value into v from public.platform_settings where key = _key;
  return coalesce(v, '{}'::jsonb);
end; $$;

create or replace function public.admin_set_platform_setting(_key text, _value jsonb, _is_secret boolean default false)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from public.platform_admins where user_id = auth.uid() and role = 'super_admin') then
    raise exception 'forbidden';
  end if;
  insert into public.platform_settings(key, value, is_secret, updated_at, updated_by)
  values (_key, _value, _is_secret, now(), auth.uid())
  on conflict (key) do update
    set value = excluded.value, is_secret = excluded.is_secret,
        updated_at = now(), updated_by = auth.uid();
end; $$;

grant execute on function public.admin_get_platform_setting(text) to authenticated;
grant execute on function public.admin_set_platform_setting(text, jsonb, boolean) to authenticated;
