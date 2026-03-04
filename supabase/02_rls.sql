-- Podravka Game - Supabase RLS (Korak 2)
-- Pokreni nakon 01_schema.sql

alter table public.submissions enable row level security;

-- Korisnik moze samo unijeti novu prijavu (insert), ne moze citati/mijenjati/bristi.
drop policy if exists "anon_insert_submissions" on public.submissions;
create policy "anon_insert_submissions"
on public.submissions
for insert
to anon, authenticated
with check (
  status = 'pending'
  and rules_accepted = true
  and length(trim(message)) > 0
  and length(trim(full_name)) > 0
  and length(trim(address)) > 0
  and length(trim(city)) > 0
  and length(trim(postal_code)) > 0
  and length(trim(phone)) > 0
  and length(trim(email)) > 0
);

drop policy if exists "anon_select_none" on public.submissions;
drop policy if exists "anon_select_approved_stories" on public.submissions;
create policy "anon_select_approved_stories"
on public.submissions
for select
to anon, authenticated
using (status = 'approved');

