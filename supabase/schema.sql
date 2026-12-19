-- GetIN database setup for Supabase
-- Paste all of this into Supabase: SQL Editor -> New query -> Run.
-- It is safe to run more than once.

-- 1. Student and mentor profiles (one row per account) ----------------------
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  data jsonb not null default '{}'::jsonb,   -- profile, saved internships, tracker, alerts
  updated_at timestamptz not null default now()
);
alter table public.profiles enable row level security;

drop policy if exists "own profile: read"   on public.profiles;
drop policy if exists "own profile: insert" on public.profiles;
drop policy if exists "own profile: update" on public.profiles;
create policy "own profile: read"   on public.profiles for select using (auth.uid() = id);
create policy "own profile: insert" on public.profiles for insert with check (auth.uid() = id);
create policy "own profile: update" on public.profiles for update using (auth.uid() = id) with check (auth.uid() = id);

-- 2. GetIN team (admins). Add people by hand, see the end of this file -------
create table if not exists public.admins (
  user_id uuid primary key references auth.users(id) on delete cascade
);
alter table public.admins enable row level security;
-- no policies: only the Supabase dashboard can read or change this table

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.admins where user_id = auth.uid());
$$;

-- 3. Mentors: they apply, the GetIN team approves ---------------------------
create table if not exists public.mentors (
  id uuid primary key references auth.users(id) on delete cascade,
  name text not null,
  university text,
  course text,
  company text not null,           -- where they interned
  intern_year text,
  linkedin text,
  focus text[] not null default '{}',
  bio text,
  photo_url text,
  booking_link text,               -- e.g. their Cal.com link
  sessions_per_month int,
  status text not null default 'pending' check (status in ('pending','approved','rejected','paused')),
  created_at timestamptz not null default now()
);
alter table public.mentors enable row level security;

drop policy if exists "mentors: public can see approved" on public.mentors;
drop policy if exists "mentors: apply as yourself"      on public.mentors;
drop policy if exists "mentors: edit own"               on public.mentors;
drop policy if exists "mentors: admin edits"            on public.mentors;
create policy "mentors: public can see approved" on public.mentors for select
  using (status = 'approved' or auth.uid() = id or public.is_admin());
create policy "mentors: apply as yourself" on public.mentors for insert
  with check (auth.uid() = id and status = 'pending');
create policy "mentors: edit own" on public.mentors for update
  using (auth.uid() = id) with check (auth.uid() = id);
create policy "mentors: admin edits" on public.mentors for update
  using (public.is_admin()) with check (public.is_admin());

-- mentors can edit their details but never approve themselves
create or replace function public.mentors_keep_status() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.status is distinct from old.status and not public.is_admin() then
    new.status := old.status;
  end if;
  return new;
end $$;
drop trigger if exists mentors_keep_status on public.mentors;
create trigger mentors_keep_status before update on public.mentors
  for each row execute function public.mentors_keep_status();

-- 4. Session requests between students and mentors --------------------------
create table if not exists public.session_requests (
  id bigint generated always as identity primary key,
  student_id uuid not null references auth.users(id) on delete cascade,
  mentor_id uuid not null references public.mentors(id) on delete cascade,
  requested_time text not null,
  note text,
  status text not null default 'requested' check (status in ('requested','confirmed','declined','cancelled','done')),
  created_at timestamptz not null default now()
);
alter table public.session_requests enable row level security;

drop policy if exists "requests: student creates" on public.session_requests;
drop policy if exists "requests: both sides read" on public.session_requests;
drop policy if exists "requests: both sides update" on public.session_requests;
create policy "requests: student creates" on public.session_requests for insert
  with check (auth.uid() = student_id and status = 'requested'
              and exists (select 1 from public.mentors m where m.id = mentor_id and m.status = 'approved'));
create policy "requests: both sides read" on public.session_requests for select
  using (auth.uid() in (student_id, mentor_id) or public.is_admin());
create policy "requests: both sides update" on public.session_requests for update
  using (auth.uid() in (student_id, mentor_id) or public.is_admin());

-- students may only cancel; mentors may only confirm, decline or mark done
create or replace function public.requests_check_status() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if public.is_admin() then return new; end if;
  if auth.uid() = old.student_id and new.status not in ('cancelled', old.status) then
    raise exception 'Students can only cancel a request';
  end if;
  if auth.uid() = old.mentor_id and new.status not in ('confirmed','declined','done', old.status) then
    raise exception 'Mentors can only confirm, decline or complete a request';
  end if;
  new.student_id := old.student_id; new.mentor_id := old.mentor_id;
  return new;
end $$;
drop trigger if exists requests_check_status on public.session_requests;
create trigger requests_check_status before update on public.session_requests
  for each row execute function public.requests_check_status();

-- 5. "Delete my account" button on the site ---------------------------------
create or replace function public.delete_my_account() returns void
language sql security definer set search_path = public, auth as $$
  delete from auth.users where id = auth.uid();
$$;
revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;

-- 6. Make yourself an admin (run separately, after you have signed up on the site):
-- insert into public.admins (user_id)
--   select id from auth.users where email = 'your-email@example.com';

-- 7. Trigger helpers run automatically; nobody needs to call them directly
revoke execute on function public.mentors_keep_status() from public, anon, authenticated;
revoke execute on function public.requests_check_status() from public, anon, authenticated;
