-- VESTORA Notifications v1
-- Run this whole file in Supabase SQL Editor.
create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 120),
  message text not null check (char_length(message) between 1 and 1000),
  type text not null default 'announcement'
    check (type in ('announcement','deposit','withdrawal','transaction','security','market','system')),
  is_read boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists notifications_user_created_idx
  on public.notifications (user_id, created_at desc);
create index if not exists notifications_user_unread_idx
  on public.notifications (user_id, is_read)
  where is_read = false;

alter table public.notifications enable row level security;

drop policy if exists "Users read own notifications" on public.notifications;
create policy "Users read own notifications"
  on public.notifications for select
  to authenticated
  using (auth.uid() = user_id);

drop policy if exists "Users mark own notifications read" on public.notifications;
create policy "Users mark own notifications read"
  on public.notifications for update
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- No direct client INSERT or DELETE policy is created.
revoke all on public.notifications from anon, authenticated;
grant select on public.notifications to authenticated;
grant update (is_read) on public.notifications to authenticated;

-- Admin-only announcement RPC. One notification is created per auth user.
create or replace function public.vestora_send_announcement(
  p_title text,
  p_message text,
  p_type text default 'announcement'
)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  inserted_count integer;
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;

  if not exists (
    select 1
    from public.user_roles ur
    where ur.user_id = auth.uid()
      and lower(ur.role) = 'admin'
  ) then
    raise exception 'Admin access required';
  end if;

  if p_title is null or char_length(trim(p_title)) < 1 or char_length(p_title) > 120 then
    raise exception 'Title must be between 1 and 120 characters';
  end if;
  if p_message is null or char_length(trim(p_message)) < 1 or char_length(p_message) > 1000 then
    raise exception 'Message must be between 1 and 1000 characters';
  end if;
  if p_type not in ('announcement','system','security','market') then
    raise exception 'Invalid announcement type';
  end if;

  insert into public.notifications (user_id, title, message, type)
  select id, trim(p_title), trim(p_message), p_type
  from auth.users;

  get diagnostics inserted_count = row_count;
  return inserted_count;
end;
$$;

revoke all on function public.vestora_send_announcement(text,text,text) from public;
grant execute on function public.vestora_send_announcement(text,text,text) to authenticated;
