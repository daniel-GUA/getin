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

-- 8. Shared internship experiences (the "Share your internship" form, #/share)
--    Anyone can submit with consent. Only admins can read raw rows.
--    The site reads a safe summary through get_intern_insights(), which never
--    returns email, university or mentor interest.
create table if not exists public.intern_reports (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  company text not null check (char_length(company) between 1 and 120),
  role text check (char_length(role) <= 120),
  year text check (char_length(year) <= 20),
  course_level text check (char_length(course_level) <= 120),
  university text check (char_length(university) <= 160),
  found_via text check (char_length(found_via) <= 160),
  stages text[] default '{}',
  time_to_offer text check (char_length(time_to_offer) <= 80),
  paid text check (char_length(paid) <= 80),
  helped text[] default '{}' check (coalesce(array_length(helped,1),0) <= 3),
  biggest text check (char_length(biggest) <= 1500),
  questions text check (char_length(questions) <= 3000),
  wish text check (char_length(wish) <= 1500),
  advice text check (char_length(advice) <= 1500),
  mentor_interest text check (char_length(mentor_interest) <= 40),
  contact_email text check (char_length(contact_email) <= 200),
  consent boolean not null check (consent = true),
  quote_name boolean not null default false,
  display_name text check (char_length(display_name) <= 80),
  approved boolean not null default true
);
alter table public.intern_reports enable row level security;
create policy "anyone can share with consent" on public.intern_reports
  for insert to anon, authenticated with check (consent = true and approved = true);
create policy "admins read reports" on public.intern_reports
  for select to authenticated using (public.is_admin());
create policy "admins moderate reports" on public.intern_reports
  for update to authenticated using (public.is_admin()) with check (public.is_admin());

create or replace function public.get_intern_insights()
returns table (company text, role text, year text, course_level text, found_via text,
  stages text[], time_to_offer text, paid text, helped text[], biggest text,
  questions text, wish text, advice text, shown_name text)
language sql stable security definer set search_path = public as $$
  select company, role, year, course_level, found_via, stages, time_to_offer, paid,
         helped, biggest, questions, wish, advice,
         case when quote_name then display_name end
  from public.intern_reports where approved order by created_at desc limit 500;
$$;
grant execute on function public.get_intern_insights() to anon, authenticated;

-- 9. Aptitude test results (practice, timed, practice exams and proctored tests)
--    Students can save and read only their own results; admins can read all.
--    No update or delete policies, so a saved result cannot be changed.
--    Deleting the account (auth.users) removes the results too.
create table if not exists public.test_attempts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  test text not null check (char_length(test) between 1 and 40),
  mode text not null check (mode in ('practice','timed','practice_exam','proctored')),
  score int not null check (score >= 0),
  total int not null check (total > 0 and total <= 200 and score <= total),
  percent int generated always as ((score * 100) / total) stored,
  sections jsonb not null default '[]'::jsonb check (jsonb_typeof(sections) = 'array' and pg_column_size(sections) < 8000),
  flags jsonb not null default '[]'::jsonb check (jsonb_typeof(flags) = 'array' and pg_column_size(flags) < 8000),
  warnings jsonb not null default '[]'::jsonb check (jsonb_typeof(warnings) = 'array' and pg_column_size(warnings) < 8000),
  status text not null check (status in ('completed','passed_rules','not_successful','abandoned')),
  seconds_used int not null default 0 check (seconds_used >= 0 and seconds_used <= 3 * 3600),
  device text check (char_length(device) <= 40),
  created_at timestamptz not null default now()
);
create index if not exists test_attempts_user_idx on public.test_attempts (user_id, created_at desc);
alter table public.test_attempts enable row level security;
create policy "students save their own attempts" on public.test_attempts
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy "students read their own attempts" on public.test_attempts
  for select to authenticated using (user_id = (select auth.uid()) or public.is_admin());


-- 10. Live opportunities: companies GetIN watches, openings it finds, checker runs and settings.
--     Openings start as 'new' and students see them only after an admin approves them.
-- Companies whose careers pages GetIN watches
create table if not exists public.companies (
  id bigint generated always as identity primary key,
  name text not null check (char_length(name) between 1 and 160),
  domain text not null unique check (char_length(domain) between 3 and 120),
  sector text check (char_length(sector) <= 60),
  careers_url text check (char_length(careers_url) <= 600),
  ats text check (char_length(ats) <= 30),
  status text not null default 'new' check (status in ('new','ok','no_careers_page','needs_browser','unreachable','blocked','error','paused')),
  active boolean not null default true,
  last_checked timestamptz,
  last_ok timestamptz,
  error text check (char_length(error) <= 300),
  openings_seen int not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists companies_check_idx on public.companies (active, last_checked nulls first);

-- Openings the checker finds; a person approves them before students see them
create table if not exists public.openings (
  id uuid primary key default gen_random_uuid(),
  company_id bigint not null references public.companies(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 300),
  url text not null unique check (char_length(url) <= 1000),
  location text check (char_length(location) <= 200),
  source text check (char_length(source) <= 30),
  engineering boolean not null default false,
  in_nigeria boolean not null default false,
  status text not null default 'new' check (status in ('new','approved','rejected','closed')),
  first_seen timestamptz not null default now(),
  last_seen timestamptz not null default now(),
  gone_at timestamptz,
  -- filled in by the reviewer
  courses text[] not null default '{}',
  levels text[] not null default '{}',
  min_cgpa numeric(3,2) check (min_cgpa is null or (min_cgpa >= 0 and min_cgpa <= 5)),
  closes date,
  paid text check (paid in ('paid','unpaid','unknown')),
  kind text check (kind in ('siwes','internship','graduate','programme')),
  notes text check (char_length(notes) <= 1000),
  reviewed_by uuid references auth.users(id) on delete set null,
  reviewed_at timestamptz
);
create index if not exists openings_status_idx on public.openings (status, first_seen desc);
create index if not exists openings_company_idx on public.openings (company_id);

-- One row per checker run, for monitoring
create table if not exists public.checker_runs (
  id bigint generated always as identity primary key,
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  checked int not null default 0,
  found int not null default 0,
  new_openings int not null default 0,
  errors int not null default 0,
  note text
);

-- Private settings (no policies: only the service role can read)
create table if not exists public.checker_config (
  key text primary key,
  value text not null
);

alter table public.companies enable row level security;
alter table public.openings enable row level security;
alter table public.checker_runs enable row level security;
alter table public.checker_config enable row level security;

-- Students and visitors see only approved openings, and the companies' names
create policy "public reads approved openings" on public.openings
  for select to anon, authenticated using (status = 'approved' or (select public.is_admin()));
create policy "admins review openings" on public.openings
  for update to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));
create policy "public reads companies" on public.companies
  for select to anon, authenticated using (true);
create policy "admins edit companies" on public.companies
  for update to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));
create policy "admins add companies" on public.companies
  for insert to authenticated with check ((select public.is_admin()));
create policy "admins read runs" on public.checker_runs
  for select to authenticated using ((select public.is_admin()));

-- A random key the scheduler sends to the checker
insert into public.checker_config (key, value)
values ('run_key', encode(gen_random_bytes(24), 'hex'))
on conflict (key) do nothing;

-- 11. Schedules (pg_cron + pg_net): check 30 companies every 5 minutes, reload the list daily.
create extension if not exists pg_net;
create extension if not exists pg_cron;

-- Runs the checker every 5 minutes; each run checks the 30 companies checked longest ago
select cron.schedule(
  'getin-career-check',
  '*/5 * * * *',
  $$
  select net.http_post(
    url := 'https://qonyfcvgmxmdwksuctib.supabase.co/functions/v1/career-check',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-run-key', (select value from public.checker_config where key = 'run_key')),
    body := '{}'::jsonb,
    timeout_milliseconds := 150000
  );
  $$
);

-- Reloads the company list from the website repo once a day (picks up new companies)
select cron.schedule(
  'getin-company-list-sync',
  '17 3 * * *',
  $$
  select net.http_post(
    url := 'https://qonyfcvgmxmdwksuctib.supabase.co/functions/v1/career-check',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-run-key', (select value from public.checker_config where key = 'run_key')),
    body := '{"action":"sync"}'::jsonb,
    timeout_milliseconds := 150000
  );
  $$
);

-- 12. found_url: the link the checker found. The reviewer may change url (the link students see)
--     without the checker treating it as a new opening.
alter table public.openings add column if not exists found_url text;
update public.openings set found_url = url where found_url is null;
alter table public.openings alter column found_url set not null;
alter table public.openings drop constraint if exists openings_url_key;
create unique index if not exists openings_found_url_key on public.openings (found_url);
alter table public.openings add constraint openings_found_url_len check (char_length(found_url) <= 1000);
-- 13. Certificates for proctored tests passed with no rule breaks and at least 70%.
--     Only issue_certificate() can create one, and only for the student's own attempt.
--     Anyone with the code can look one up with get_certificate(), which returns no account details.
create table if not exists public.certificates (
  code text primary key check (code ~ '^[A-Z2-9]{8}$'),
  user_id uuid not null references auth.users(id) on delete cascade,
  attempt_id uuid not null unique references public.test_attempts(id) on delete cascade,
  name text not null check (char_length(name) between 2 and 80),
  test text not null check (char_length(test) between 1 and 40),
  test_name text not null check (char_length(test_name) between 1 and 80),
  score int not null,
  total int not null,
  percent int not null,
  issued_at timestamptz not null default now()
);
alter table public.certificates enable row level security;
create policy "students read their own certificates" on public.certificates
  for select to authenticated using (user_id = (select auth.uid()) or (select public.is_admin()));

create or replace function public.issue_certificate(p_attempt uuid, p_name text, p_test_name text)
returns text language plpgsql security definer set search_path = public as $$
declare a public.test_attempts; c text; nm text := btrim(coalesce(p_name, ''));
begin
  if auth.uid() is null then raise exception 'Log in first'; end if;
  select * into a from public.test_attempts where id = p_attempt and user_id = auth.uid();
  if not found then raise exception 'Result not found'; end if;
  if a.mode <> 'proctored' or a.status <> 'passed_rules' or a.percent < 70 then
    raise exception 'Certificates are for proctored tests passed with no rule breaks and 70%% or more';
  end if;
  if char_length(nm) < 2 then raise exception 'Add your full name to your profile first'; end if;
  select code into c from public.certificates where attempt_id = p_attempt;
  if found then return c; end if;
  loop
    c := substr(translate(upper(encode(extensions.gen_random_bytes(12), 'base64')), '+/=01OIL', ''), 1, 8);
    exit when c ~ '^[A-Z2-9]{8}$' and not exists (select 1 from public.certificates where code = c);
  end loop;
  insert into public.certificates (code, user_id, attempt_id, name, test, test_name, score, total, percent)
  values (c, auth.uid(), a.id, left(nm, 80), a.test, left(btrim(coalesce(p_test_name, a.test)), 80), a.score, a.total, a.percent);
  return c;
end $$;
revoke execute on function public.issue_certificate(uuid, text, text) from public, anon;
grant execute on function public.issue_certificate(uuid, text, text) to authenticated;

create or replace function public.get_certificate(p_code text)
returns table (code text, name text, test_name text, score int, total int, percent int, issued_at timestamptz)
language sql stable security definer set search_path = public as $$
  select code, name, test_name, score, total, percent, issued_at from public.certificates where code = upper(btrim(p_code));
$$;
grant execute on function public.get_certificate(text) to anon, authenticated;
