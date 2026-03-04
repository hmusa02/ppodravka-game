-- Korak 3: privatne kartice "samo moje prijave" + max 3 approved
-- Pokreni nakon 01_schema.sql i 02_rls.sql

alter table public.submissions
  add column if not exists viewer_token text;

update public.submissions
set viewer_token = coalesce(viewer_token, '')
where viewer_token is null;

alter table public.submissions
  alter column viewer_token set default '';

-- Insert policy mora dozvoliti viewer_token
drop policy if exists "anon_insert_submissions" on public.submissions;
create policy "anon_insert_submissions"
on public.submissions
for insert
to anon, authenticated
with check (
  coalesce(status, 'pending') = 'pending'
  and coalesce(rules_accepted, false) = true
  and length(trim(coalesce(message, ''))) > 0
  and length(trim(coalesce(full_name, ''))) > 0
  and length(trim(coalesce(address, ''))) > 0
  and length(trim(coalesce(city, ''))) > 0
  and length(trim(coalesce(postal_code, ''))) > 0
  and length(trim(coalesce(phone, ''))) > 0
  and length(trim(coalesce(email, ''))) > 0
  and length(trim(coalesce(viewer_token, ''))) >= 0
);

-- Ukloni javni select nad tabelom
drop policy if exists "anon_select_approved_stories" on public.submissions;
drop policy if exists "anon_select_none" on public.submissions;
create policy "anon_select_none"
on public.submissions
for select
to anon, authenticated
using (false);

create or replace function public.get_my_stories(p_viewer_token text)
returns table (
  id bigint,
  full_name text,
  message text,
  created_at timestamptz,
  approved_at timestamptz
)
language sql
security definer
set search_path = public
as $$
  select
    s.id,
    s.full_name,
    s.message,
    s.created_at,
    s.approved_at
  from public.submissions s
  where s.status = 'approved'
    and s.viewer_token = p_viewer_token
  order by s.approved_at desc nulls last, s.created_at desc
  limit 3;
$$;

revoke all on function public.get_my_stories(text) from public;
grant execute on function public.get_my_stories(text) to anon, authenticated;

