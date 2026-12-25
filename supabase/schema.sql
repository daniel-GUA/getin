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
-- 14. Student profiles, points and rankings.
--     student_profiles: what a student chooses to show. Private unless is_public is on.
--     activity: points for things GetIN can't see in test_attempts (mock interviews, CV checks,
--     applications tracked, daily visits). Only log_activity() writes here, with daily caps.
--     Points are worked out in the database from test_attempts and activity, never sent by the browser.
create table if not exists public.student_profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  handle text unique check (handle ~ '^[a-z0-9][a-z0-9-]{2,29}$'),
  nickname text check (char_length(btrim(nickname)) between 2 and 24 and nickname !~ '[<>]'),
  full_name text check (char_length(full_name) <= 80),
  university text check (char_length(university) <= 80),
  course text check (char_length(course) <= 80),
  level text check (char_length(level) <= 10),
  bio text check (char_length(bio) <= 300),
  skills text[] not null default '{}' check (cardinality(skills) <= 12),
  linkedin text check (linkedin is null or (linkedin ~ '^https://([a-z]+\.)?linkedin\.com/' and char_length(linkedin) <= 200)),
  website text check (website is null or (website ~ '^https://' and char_length(website) <= 200)),
  is_public boolean not null default false,
  on_leaderboard boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index if not exists student_profiles_nickname_key on public.student_profiles (lower(btrim(nickname)));
alter table public.student_profiles enable row level security;
create policy "students read their own profile" on public.student_profiles
  for select to authenticated using (id = (select auth.uid()) or (select public.is_admin()));
create policy "students create their own profile" on public.student_profiles
  for insert to authenticated with check (id = (select auth.uid()));
create policy "students edit their own profile" on public.student_profiles
  for update to authenticated using (id = (select auth.uid())) with check (id = (select auth.uid()));

create table if not exists public.activity (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  kind text not null check (kind in ('visit','mock_interview','cv_check','application')),
  ref text not null check (char_length(ref) <= 80),
  points int not null check (points between 0 and 50),
  day date not null default (now() at time zone 'Africa/Lagos')::date,
  created_at timestamptz not null default now(),
  unique (user_id, kind, ref)
);
create index if not exists activity_user_day_idx on public.activity (user_id, day);
alter table public.activity enable row level security;
create policy "students read their own activity" on public.activity
  for select to authenticated using (user_id = (select auth.uid()));

-- Points per kind and the most that count each day
create or replace function public.log_activity(p_kind text, p_ref text default null)
returns int language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); d date := (now() at time zone 'Africa/Lagos')::date;
  pts int; cap int; n int; r text;
begin
  if uid is null then return 0; end if;
  case p_kind
    when 'visit' then pts := 3; cap := 1;
    when 'mock_interview' then pts := 10; cap := 3;
    when 'cv_check' then pts := 10; cap := 1;
    when 'application' then pts := 15; cap := 5;
    else return 0;
  end case;
  r := left(coalesce(nullif(btrim(p_ref), ''), d::text), 80);
  if p_kind in ('visit', 'cv_check') then r := d::text; end if;
  select count(*) into n from public.activity where user_id = uid and kind = p_kind and day = d;
  if n >= cap then return 0; end if;
  insert into public.activity (user_id, kind, ref, points, day) values (uid, p_kind, r, pts, d)
  on conflict (user_id, kind, ref) do nothing;
  if not found then return 0; end if;
  return pts;
end $$;
revoke execute on function public.log_activity(text, text) from public, anon;
grant execute on function public.log_activity(text, text) to authenticated;

-- Start of this week (Monday, Lagos time) or of the academic session (1 September)
create or replace function public.period_start(p text) returns timestamptz
language sql stable set search_path = public as $$
  select case when p = 'week' then (date_trunc('week', now() at time zone 'Africa/Lagos') at time zone 'Africa/Lagos')
  else make_timestamptz(
    extract(year from now() at time zone 'Africa/Lagos')::int - case when extract(month from now() at time zone 'Africa/Lagos') >= 9 then 0 else 1 end,
    9, 1, 0, 0, 0, 'Africa/Lagos') end;
$$;

-- Points since a date, for every student who has any
--   proctored: best score on each proctored test passed with no rule breaks (up to 100 per test)
--   practice: 5 per finished practice or timed test, up to 6 a day
--   activity: mock interviews, CV checks, applications tracked, daily visits
create or replace function public.points_since(p_since timestamptz)
returns table (user_id uuid, proctored int, practice int, activity int, active_days int, total int)
language sql stable security definer set search_path = public as $$
  with pr as (
    select x.user_id, sum(x.best) as v from (
      select t.user_id, t.test, max(t.percent) as best from public.test_attempts t
      where t.mode = 'proctored' and t.status = 'passed_rules' and t.created_at >= p_since group by 1, 2) x group by 1),
  pa as (
    select y.user_id, sum(least(y.n, 6)) * 5 as v from (
      select t.user_id, (t.created_at at time zone 'Africa/Lagos')::date as d, count(*) as n from public.test_attempts t
      where t.mode <> 'proctored' and t.status in ('completed', 'passed_rules') and t.created_at >= p_since group by 1, 2) y group by 1),
  ac as (select a.user_id, sum(a.points) as v from public.activity a where a.created_at >= p_since group by 1),
  dd as (
    select z.user_id, count(distinct z.d) as v from (
      select a.user_id, a.day as d from public.activity a where a.created_at >= p_since
      union select t.user_id, (t.created_at at time zone 'Africa/Lagos')::date from public.test_attempts t where t.created_at >= p_since) z group by 1),
  u as (select pr.user_id from pr union select pa.user_id from pa union select ac.user_id from ac)
  select u.user_id, coalesce(pr.v, 0)::int, coalesce(pa.v, 0)::int, coalesce(ac.v, 0)::int, coalesce(dd.v, 0)::int,
         (coalesce(pr.v, 0) + coalesce(pa.v, 0) + coalesce(ac.v, 0))::int
  from u left join pr using (user_id) left join pa using (user_id) left join ac using (user_id) left join dd using (user_id);
$$;
revoke execute on function public.points_since(timestamptz) from public, anon, authenticated;

-- Students ranking. p_period: 'week' or 'session'. p_scope: 'all', 'school' or 'course' (school and course need a signed-in student)
create or replace function public.get_leaderboard(p_period text, p_scope text default 'all', p_limit int default 50)
returns table (rank int, nickname text, university text, course text, level text, handle text, points int, is_me boolean)
language sql stable security definer set search_path = public as $$
  with me as (select sp.university, sp.course from public.student_profiles sp where sp.id = auth.uid()),
  r as (
    select sp.id, sp.nickname, sp.university, sp.course, sp.level, case when sp.is_public then sp.handle end as handle, p.total
    from public.points_since(public.period_start(p_period)) p join public.student_profiles sp on sp.id = p.user_id
    where sp.on_leaderboard and sp.nickname is not null and p.total > 0
      and (p_scope = 'all'
        or (p_scope = 'school' and sp.university = (select me.university from me))
        or (p_scope = 'course' and sp.university = (select me.university from me) and sp.course = (select me.course from me))))
  select (rank() over (order by r.total desc))::int, r.nickname, r.university, r.course, r.level, r.handle, r.total, r.id = auth.uid()
  from r order by 1, 2 limit least(greatest(coalesce(p_limit, 50), 1), 100);
$$;
grant execute on function public.get_leaderboard(text, text, int) to anon, authenticated;

-- Universities ranking: total points of their students who are on the leaderboard
create or replace function public.get_school_leaderboard(p_period text)
returns table (rank int, university text, students int, points int, average int)
language sql stable security definer set search_path = public as $$
  with s as (
    select sp.university, count(*) as n, sum(p.total) as t
    from public.points_since(public.period_start(p_period)) p join public.student_profiles sp on sp.id = p.user_id
    where sp.on_leaderboard and sp.university is not null and p.total > 0 group by 1)
  select (rank() over (order by s.t desc))::int, s.university, s.n::int, s.t::int, (s.t / s.n)::int from s order by 1, 2 limit 50;
$$;
grant execute on function public.get_school_leaderboard(text) to anon, authenticated;

-- The signed-in student's own points, rank and streak
create or replace function public.my_standing(p_period text, p_scope text default 'all')
returns json language plpgsql stable security definer set search_path = public as $$
declare uid uuid := auth.uid(); p record; rk int; outof int; st int := 0; d date := (now() at time zone 'Africa/Lagos')::date; sp record;
begin
  if uid is null then return null; end if;
  select * into sp from public.student_profiles where id = uid;
  select * into p from public.points_since(public.period_start(p_period)) x where x.user_id = uid;
  select count(*) + 1 into rk from public.get_leaderboard(p_period, p_scope, 100) l where l.points > coalesce(p.total, 0) and not l.is_me;
  select count(*) into outof from public.get_leaderboard(p_period, p_scope, 100);
  -- days in a row with any activity or test, ending today (or yesterday if nothing yet today)
  if not exists (select 1 from public.activity where user_id = uid and day = d)
     and not exists (select 1 from public.test_attempts where user_id = uid and (created_at at time zone 'Africa/Lagos')::date = d) then d := d - 1; end if;
  while exists (select 1 from public.activity where user_id = uid and day = d)
     or exists (select 1 from public.test_attempts where user_id = uid and (created_at at time zone 'Africa/Lagos')::date = d) loop
    st := st + 1; d := d - 1; exit when st >= 365;
  end loop;
  return json_build_object('points', coalesce(p.total, 0), 'proctored', coalesce(p.proctored, 0), 'practice', coalesce(p.practice, 0),
    'activity', coalesce(p.activity, 0), 'active_days', coalesce(p.active_days, 0), 'streak', st,
    'rank', case when sp.nickname is not null and sp.on_leaderboard and coalesce(p.total, 0) > 0 then rk end, 'out_of', outof,
    'listed', sp.nickname is not null and coalesce(sp.on_leaderboard, false));
end $$;
revoke execute on function public.my_standing(text, text) from public, anon;
grant execute on function public.my_standing(text, text) to authenticated;

-- A public profile, only if the student switched it on. No email, CGPA or account details.
create or replace function public.get_public_profile(p_handle text)
returns json language sql stable security definer set search_path = public as $$
  select json_build_object(
    'name', coalesce(nullif(sp.full_name, ''), sp.nickname), 'nickname', sp.nickname, 'university', sp.university, 'course', sp.course,
    'level', sp.level, 'bio', sp.bio, 'skills', sp.skills, 'linkedin', sp.linkedin, 'website', sp.website, 'since', sp.created_at,
    'certificates', coalesce((select json_agg(json_build_object('code', c.code, 'test_name', c.test_name, 'percent', c.percent, 'issued_at', c.issued_at) order by c.issued_at desc)
       from public.certificates c where c.user_id = sp.id), '[]'::json),
    'best', coalesce((select json_agg(json_build_object('test', b.test, 'percent', b.best) order by b.best desc) from (
       select t.test, max(t.percent) as best from public.test_attempts t
       where t.user_id = sp.id and t.mode = 'proctored' and t.status = 'passed_rules' group by 1) b), '[]'::json),
    'points', coalesce((select x.total from public.points_since(public.period_start('session')) x where x.user_id = sp.id), 0))
  from public.student_profiles sp where sp.handle = lower(btrim(p_handle)) and sp.is_public;
$$;
grant execute on function public.get_public_profile(text) to anon, authenticated;
-- 15. Department matches and mini mock interviews with ex-interns.
alter table public.activity drop constraint if exists activity_kind_check;
alter table public.activity add constraint activity_kind_check
  check (kind in ('visit','mock_interview','cv_check','application','match','peer_mock','peer_mentor'));

-- Department match: two students in the same course from different schools answer the same questions
create table if not exists public.matches (
  id uuid primary key default gen_random_uuid(),
  course text not null,
  seed int not null,
  n int not null default 12,
  secs int not null default 720,
  status text not null default 'waiting' check (status in ('waiting','playing','done')),
  p1 uuid not null references auth.users(id) on delete cascade,
  p1_nick text, p1_uni text, p1_started timestamptz not null default now(), p1_score int, p1_secs int, p1_done timestamptz,
  p2 uuid references auth.users(id) on delete cascade,
  p2_nick text, p2_uni text, p2_started timestamptz, p2_score int, p2_secs int, p2_done timestamptz,
  winner uuid,
  created_at timestamptz not null default now()
);
create index if not exists matches_wait_idx on public.matches (course, created_at) where p2 is null;
create index if not exists matches_p1_idx on public.matches (p1);
create index if not exists matches_p2_idx on public.matches (p2);
alter table public.matches enable row level security;
-- no policies: students use the functions below

create or replace function public.find_or_create_match()
returns json language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); sp record; m public.matches;
begin
  if uid is null then raise exception 'Log in first'; end if;
  select * into sp from public.student_profiles where id = uid;
  if sp.nickname is null or sp.course is null or sp.university is null then
    raise exception 'Set your nickname, school and course on your profile first'; end if;
  -- a match I joined or started but haven't played yet
  select * into m from public.matches where ((p1 = uid and p1_done is null) or (p2 = uid and p2_done is null)) order by created_at limit 1;
  if found then
    if m.p2 = uid and m.p2_started is null then update public.matches set p2_started = now() where id = m.id; end if;
    return public.match_json(m.id);
  end if;
  if (select count(*) from public.matches where p1 = uid and p2 is null) >= 3 then
    raise exception 'You have 3 matches waiting for an opponent. Wait for one to be taken first'; end if;
  select * into m from public.matches
   where p2 is null and course = sp.course and p1 <> uid and p1_uni is distinct from sp.university and created_at > now() - interval '7 days'
   order by created_at for update skip locked limit 1;
  if found then
    update public.matches set p2 = uid, p2_nick = sp.nickname, p2_uni = sp.university, p2_started = now(), status = 'playing' where id = m.id;
    return public.match_json(m.id);
  end if;
  insert into public.matches (course, seed, p1, p1_nick, p1_uni)
  values (sp.course, floor(random() * 2000000000)::int, uid, sp.nickname, sp.university) returning * into m;
  return public.match_json(m.id);
end $$;

create or replace function public.match_json(p_id uuid)
returns json language sql stable security definer set search_path = public as $$
  select json_build_object('id', m.id, 'course', m.course, 'seed', m.seed, 'n', m.n, 'secs', m.secs, 'status', m.status, 'created_at', m.created_at,
    'me_done', case when m.p1 = auth.uid() then m.p1_done is not null else m.p2_done is not null end,
    'me_score', case when m.p1 = auth.uid() then m.p1_score else m.p2_score end,
    'me_secs', case when m.p1 = auth.uid() then m.p1_secs else m.p2_secs end,
    'opp_nick', case when m.p1 = auth.uid() then m.p2_nick else m.p1_nick end,
    'opp_uni', case when m.p1 = auth.uid() then m.p2_uni else m.p1_uni end,
    'opp_done', case when m.p1 = auth.uid() then m.p2_done is not null else m.p1_done is not null end,
    -- the opponent's score is shown only after you have played
    'opp_score', case when (case when m.p1 = auth.uid() then m.p1_done else m.p2_done end) is null then null
                      when m.p1 = auth.uid() then m.p2_score else m.p1_score end,
    'opp_secs', case when (case when m.p1 = auth.uid() then m.p1_done else m.p2_done end) is null then null
                      when m.p1 = auth.uid() then m.p2_secs else m.p1_secs end,
    'result', case when m.status <> 'done' then null when m.winner is null then 'draw' when m.winner = auth.uid() then 'win' else 'loss' end)
  from public.matches m where m.id = p_id and auth.uid() in (m.p1, m.p2);
$$;
revoke execute on function public.match_json(uuid) from public, anon;

create or replace function public.submit_match(p_id uuid, p_score int)
returns json language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); m public.matches; s int; d date := (now() at time zone 'Africa/Lagos')::date;
begin
  select * into m from public.matches where id = p_id and uid in (p1, p2) for update;
  if not found then raise exception 'Match not found'; end if;
  if p_score < 0 or p_score > m.n then raise exception 'Score out of range'; end if;
  if m.p1 = uid then
    if m.p1_done is not null then raise exception 'You have already played this match'; end if;
    s := least(extract(epoch from now() - m.p1_started)::int, 3600);
    update public.matches set p1_score = p_score, p1_secs = s, p1_done = now() where id = p_id returning * into m;
  else
    if m.p2_done is not null then raise exception 'You have already played this match'; end if;
    s := least(extract(epoch from now() - coalesce(m.p2_started, now()))::int, 3600);
    update public.matches set p2_score = p_score, p2_secs = s, p2_done = now() where id = p_id returning * into m;
  end if;
  insert into public.activity (user_id, kind, ref, points, day) values (uid, 'match', p_id::text || '-play', 5, d) on conflict do nothing;
  if m.p1_done is not null and m.p2_done is not null then
    update public.matches set status = 'done', winner = case
      when p1_score > p2_score then p1 when p2_score > p1_score then p2
      when p1_secs < p2_secs then p1 when p2_secs < p1_secs then p2 else null end
    where id = p_id returning * into m;
    if m.winner is not null then
      insert into public.activity (user_id, kind, ref, points, day) values (m.winner, 'match', p_id::text || '-win', 15, d) on conflict do nothing;
    else
      insert into public.activity (user_id, kind, ref, points, day) values (m.p1, 'match', p_id::text || '-draw', 5, d), (m.p2, 'match', p_id::text || '-draw', 5, d) on conflict do nothing;
    end if;
  end if;
  return public.match_json(p_id);
end $$;

create or replace function public.my_matches()
returns json language sql stable security definer set search_path = public as $$
  select coalesce(json_agg(public.match_json(x.id) order by x.created_at desc), '[]'::json)
  from (select id, created_at from public.matches where auth.uid() in (p1, p2) order by created_at desc limit 20) x;
$$;
revoke execute on function public.find_or_create_match() from public, anon;
revoke execute on function public.submit_match(uuid, int) from public, anon;
revoke execute on function public.my_matches() from public, anon;
grant execute on function public.find_or_create_match() to authenticated;
grant execute on function public.submit_match(uuid, int) to authenticated;
grant execute on function public.my_matches() to authenticated;
grant execute on function public.match_json(uuid) to authenticated;

-- Internship experience on profiles, and whether the student offers mini mock interviews
alter table public.student_profiles add column if not exists experience jsonb not null default '[]'::jsonb;
alter table public.student_profiles add column if not exists mentor_open boolean not null default false;
alter table public.student_profiles drop constraint if exists student_profiles_experience_check;
alter table public.student_profiles add constraint student_profiles_experience_check
  check (jsonb_typeof(experience) = 'array' and jsonb_array_length(experience) <= 5 and pg_column_size(experience) < 4000);

create table if not exists public.peer_requests (
  id bigint generated always as identity primary key,
  from_id uuid not null references auth.users(id) on delete cascade,
  to_id uuid not null references auth.users(id) on delete cascade,
  company text not null check (char_length(company) between 1 and 80),
  times text not null check (char_length(times) between 3 and 200),
  note text check (char_length(note) <= 500),
  contact text not null check (char_length(contact) between 5 and 120),
  reply text check (char_length(reply) <= 300),
  status text not null default 'requested' check (status in ('requested','accepted','declined','cancelled','done')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists peer_requests_from_idx on public.peer_requests (from_id);
create index if not exists peer_requests_to_idx on public.peer_requests (to_id);
alter table public.peer_requests enable row level security;
-- no policies: the contact is shown to the ex-intern only after they accept, so all access is through functions

create or replace function public.get_ex_interns(p_company text default null)
returns table (handle text, name text, nickname text, university text, course text, level text, experience jsonb, sessions int)
language sql stable security definer set search_path = public as $$
  select sp.handle, coalesce(nullif(sp.full_name, ''), sp.nickname), sp.nickname, sp.university, sp.course, sp.level, sp.experience,
    (select count(*) from public.peer_requests r where r.to_id = sp.id and r.status = 'done')::int
  from public.student_profiles sp
  where sp.is_public and sp.mentor_open and sp.handle is not null and jsonb_array_length(sp.experience) > 0
    and sp.id is distinct from auth.uid()
    and (p_company is null or p_company = '' or exists (select 1 from jsonb_array_elements(sp.experience) e where e->>'company' ilike '%' || p_company || '%'))
  order by 8 desc, sp.updated_at desc limit 60;
$$;
grant execute on function public.get_ex_interns(text) to anon, authenticated;

create or replace function public.request_peer_mock(p_handle text, p_company text, p_times text, p_note text, p_contact text)
returns bigint language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); t record; me record; rid bigint;
begin
  if uid is null then raise exception 'Log in first'; end if;
  select * into me from public.student_profiles where id = uid;
  if me.nickname is null then raise exception 'Set up your profile first, so they know who is asking'; end if;
  select * into t from public.student_profiles where handle = lower(btrim(p_handle)) and is_public and mentor_open;
  if not found then raise exception 'This student isn’t taking requests'; end if;
  if t.id = uid then raise exception 'You can’t request yourself'; end if;
  if exists (select 1 from public.peer_requests where from_id = uid and to_id = t.id and status in ('requested','accepted')) then
    raise exception 'You already have a request with this student'; end if;
  if (select count(*) from public.peer_requests where from_id = uid and status = 'requested') >= 3 then
    raise exception 'You have 3 requests waiting for an answer. Wait for a reply first'; end if;
  if (select count(*) from public.peer_requests where from_id = uid and created_at > now() - interval '1 day') >= 5 then
    raise exception 'You can send up to 5 requests a day'; end if;
  insert into public.peer_requests (from_id, to_id, company, times, note, contact)
  values (uid, t.id, btrim(p_company), btrim(p_times), nullif(btrim(p_note), ''), btrim(p_contact)) returning id into rid;
  return rid;
end $$;

create or replace function public.respond_peer_request(p_id bigint, p_accept boolean, p_reply text)
returns void language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid();
begin
  if p_accept and char_length(btrim(coalesce(p_reply, ''))) < 3 then raise exception 'Add a time and how to meet (for example a Google Meet link)'; end if;
  update public.peer_requests set status = case when p_accept then 'accepted' else 'declined' end,
    reply = nullif(btrim(coalesce(p_reply, '')), ''), updated_at = now()
  where id = p_id and to_id = uid and status = 'requested';
  if not found then raise exception 'Request not found'; end if;
end $$;

create or replace function public.update_peer_request(p_id bigint, p_action text)
returns void language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); r public.peer_requests; d date := (now() at time zone 'Africa/Lagos')::date;
begin
  select * into r from public.peer_requests where id = p_id and from_id = uid for update;
  if not found then raise exception 'Request not found'; end if;
  if p_action = 'cancel' and r.status in ('requested','accepted') then
    update public.peer_requests set status = 'cancelled', updated_at = now() where id = p_id;
  elsif p_action = 'done' and r.status = 'accepted' then
    update public.peer_requests set status = 'done', updated_at = now() where id = p_id;
    insert into public.activity (user_id, kind, ref, points, day) values
      (r.from_id, 'peer_mock', p_id::text, 10, d), (r.to_id, 'peer_mentor', p_id::text, 25, d) on conflict do nothing;
  else raise exception 'That can’t be done now';
  end if;
end $$;

create or replace function public.my_peer_requests()
returns json language sql stable security definer set search_path = public as $$
  select json_build_object(
    'incoming', coalesce((select json_agg(json_build_object('id', r.id, 'status', r.status, 'company', r.company, 'times', r.times, 'note', r.note,
        'contact', case when r.status = 'accepted' then r.contact end, 'reply', r.reply, 'created_at', r.created_at,
        'name', coalesce(nullif(p.full_name, ''), p.nickname), 'university', p.university, 'course', p.course, 'level', p.level,
        'handle', case when p.is_public then p.handle end) order by r.created_at desc)
      from public.peer_requests r join public.student_profiles p on p.id = r.from_id where r.to_id = auth.uid()), '[]'::json),
    'outgoing', coalesce((select json_agg(json_build_object('id', r.id, 'status', r.status, 'company', r.company, 'times', r.times, 'note', r.note,
        'reply', case when r.status in ('accepted','done') then r.reply end, 'created_at', r.created_at,
        'name', coalesce(nullif(p.full_name, ''), p.nickname), 'university', p.university, 'handle', p.handle) order by r.created_at desc)
      from public.peer_requests r join public.student_profiles p on p.id = r.to_id where r.from_id = auth.uid()), '[]'::json));
$$;
revoke execute on function public.request_peer_mock(text, text, text, text, text) from public, anon;
revoke execute on function public.respond_peer_request(bigint, boolean, text) from public, anon;
revoke execute on function public.update_peer_request(bigint, text) from public, anon;
revoke execute on function public.my_peer_requests() from public, anon;
grant execute on function public.request_peer_mock(text, text, text, text, text) to authenticated;
grant execute on function public.respond_peer_request(bigint, boolean, text) to authenticated;
grant execute on function public.update_peer_request(bigint, text) to authenticated;
grant execute on function public.my_peer_requests() to authenticated;

-- Public profile now includes internship experience and whether they take mock interview requests
create or replace function public.get_public_profile(p_handle text)
returns json language sql stable security definer set search_path = public as $$
  select json_build_object(
    'name', coalesce(nullif(sp.full_name, ''), sp.nickname), 'nickname', sp.nickname, 'university', sp.university, 'course', sp.course,
    'level', sp.level, 'bio', sp.bio, 'skills', sp.skills, 'linkedin', sp.linkedin, 'website', sp.website, 'since', sp.created_at,
    'experience', sp.experience, 'mentor_open', sp.mentor_open, 'is_me', sp.id = auth.uid(),
    'sessions', (select count(*) from public.peer_requests r where r.to_id = sp.id and r.status = 'done'),
    'certificates', coalesce((select json_agg(json_build_object('code', c.code, 'test_name', c.test_name, 'percent', c.percent, 'issued_at', c.issued_at) order by c.issued_at desc)
       from public.certificates c where c.user_id = sp.id), '[]'::json),
    'best', coalesce((select json_agg(json_build_object('test', b.test, 'percent', b.best) order by b.best desc) from (
       select t.test, max(t.percent) as best from public.test_attempts t
       where t.user_id = sp.id and t.mode = 'proctored' and t.status = 'passed_rules' group by 1) b), '[]'::json),
    'points', coalesce((select x.total from public.points_since(public.period_start('session')) x where x.user_id = sp.id), 0))
  from public.student_profiles sp where sp.handle = lower(btrim(p_handle)) and sp.is_public;
$$;
grant execute on function public.get_public_profile(text) to anon, authenticated;
-- 16. GetIN verifies internship experience. Only admins can change `verified`.
--     Each entry is keyed company|role|year (lower case). Editing an entry removes its tick.
alter table public.student_profiles add column if not exists verified jsonb not null default '[]'::jsonb;

create or replace function public.xp_key(e jsonb) returns text language sql immutable as $$
  select lower(btrim(coalesce(e->>'company', ''))) || '|' || lower(btrim(coalesce(e->>'role', ''))) || '|' || btrim(coalesce(e->>'year', ''));
$$;

create or replace function public.student_profiles_guard() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    if not public.is_admin() then new.verified := '[]'::jsonb; end if;
  elsif not public.is_admin() then
    new.verified := old.verified;
  end if;
  -- drop ticks for entries that no longer exist
  new.verified := coalesce((select jsonb_agg(v) from jsonb_array_elements_text(new.verified) v
    where v in (select public.xp_key(e) from jsonb_array_elements(new.experience) e)), '[]'::jsonb);
  return new;
end $$;
drop trigger if exists student_profiles_guard on public.student_profiles;
create trigger student_profiles_guard before insert or update on public.student_profiles
  for each row execute function public.student_profiles_guard();

-- experience with a verified flag on each entry
create or replace function public.xp_with_ticks(x jsonb, v jsonb) returns jsonb language sql immutable as $$
  select coalesce(jsonb_agg(e || jsonb_build_object('verified', v ? public.xp_key(e))), '[]'::jsonb) from jsonb_array_elements(x) e;
$$;

create or replace function public.admin_experience_queue()
returns json language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Admins only'; end if;
  return coalesce((select json_agg(json_build_object('id', sp.id, 'name', coalesce(nullif(sp.full_name, ''), sp.nickname), 'nickname', sp.nickname,
      'email', u.email, 'university', sp.university, 'course', sp.course, 'level', sp.level, 'linkedin', sp.linkedin, 'handle', sp.handle,
      'is_public', sp.is_public, 'mentor_open', sp.mentor_open, 'updated_at', sp.updated_at,
      'experience', public.xp_with_ticks(sp.experience, sp.verified)) order by sp.updated_at desc)
    from public.student_profiles sp join auth.users u on u.id = sp.id
    where jsonb_array_length(sp.experience) > 0), '[]'::json);
end $$;

create or replace function public.admin_set_verified(p_user uuid, p_key text, p_on boolean)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Admins only'; end if;
  update public.student_profiles set verified = case
      when p_on then (select coalesce(jsonb_agg(distinct v), '[]'::jsonb) from (select jsonb_array_elements_text(verified) v union select p_key) s)
      else (select coalesce(jsonb_agg(v), '[]'::jsonb) from jsonb_array_elements_text(verified) v where v <> p_key) end
  where id = p_user;
  if not found then raise exception 'Student not found'; end if;
end $$;
revoke execute on function public.admin_experience_queue() from public, anon;
revoke execute on function public.admin_set_verified(uuid, text, boolean) from public, anon;
grant execute on function public.admin_experience_queue() to authenticated;
grant execute on function public.admin_set_verified(uuid, text, boolean) to authenticated;

-- ex-intern list: verified first
create or replace function public.get_ex_interns(p_company text default null)
returns table (handle text, name text, nickname text, university text, course text, level text, experience jsonb, sessions int)
language sql stable security definer set search_path = public as $$
  select sp.handle, coalesce(nullif(sp.full_name, ''), sp.nickname), sp.nickname, sp.university, sp.course, sp.level,
    public.xp_with_ticks(sp.experience, sp.verified),
    (select count(*) from public.peer_requests r where r.to_id = sp.id and r.status = 'done')::int
  from public.student_profiles sp
  where sp.is_public and sp.mentor_open and sp.handle is not null and jsonb_array_length(sp.experience) > 0
    and sp.id is distinct from auth.uid()
    and (p_company is null or p_company = '' or exists (select 1 from jsonb_array_elements(sp.experience) e where e->>'company' ilike '%' || p_company || '%'))
  order by jsonb_array_length(sp.verified) > 0 desc, 8 desc, sp.updated_at desc limit 60;
$$;

create or replace function public.get_public_profile(p_handle text)
returns json language sql stable security definer set search_path = public as $$
  select json_build_object(
    'name', coalesce(nullif(sp.full_name, ''), sp.nickname), 'nickname', sp.nickname, 'university', sp.university, 'course', sp.course,
    'level', sp.level, 'bio', sp.bio, 'skills', sp.skills, 'linkedin', sp.linkedin, 'website', sp.website, 'since', sp.created_at,
    'experience', public.xp_with_ticks(sp.experience, sp.verified), 'mentor_open', sp.mentor_open, 'is_me', sp.id = auth.uid(),
    'sessions', (select count(*) from public.peer_requests r where r.to_id = sp.id and r.status = 'done'),
    'certificates', coalesce((select json_agg(json_build_object('code', c.code, 'test_name', c.test_name, 'percent', c.percent, 'issued_at', c.issued_at) order by c.issued_at desc)
       from public.certificates c where c.user_id = sp.id), '[]'::json),
    'best', coalesce((select json_agg(json_build_object('test', b.test, 'percent', b.best) order by b.best desc) from (
       select t.test, max(t.percent) as best from public.test_attempts t
       where t.user_id = sp.id and t.mode = 'proctored' and t.status = 'passed_rules' group by 1) b), '[]'::json),
    'points', coalesce((select x.total from public.points_since(public.period_start('session')) x where x.user_id = sp.id), 0))
  from public.student_profiles sp where sp.handle = lower(btrim(p_handle)) and sp.is_public;
$$;


-- ==== Server-side test scoring (Supabase function score-test, see supabase/score-test.ts) ====
create table if not exists public.test_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  kind text not null check (char_length(kind) between 1 and 40),
  mode text not null check (mode in ('practice','timed','xprac','proc')),
  seed int not null,
  n int not null check (n between 1 and 200),
  qbank text not null check (qbank ~ '^[0-9a-f]{12}$'),
  started_at timestamptz not null default now(),
  submitted_at timestamptz
);
alter table public.test_sessions enable row level security;
-- no policies: only the score-test function (service role) reads and writes test sessions
drop policy if exists "students save their own attempts" on public.test_attempts;
alter table public.matches add column if not exists qbank text;
drop function if exists public.find_or_create_match();

CREATE OR REPLACE FUNCTION public.find_or_create_match(p_qbank text DEFAULT NULL::text)
 RETURNS json
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare uid uuid := auth.uid(); sp record; m public.matches;
begin
  if uid is null then raise exception 'Log in first'; end if;
  select * into sp from public.student_profiles where id = uid;
  if sp.nickname is null or sp.course is null or sp.university is null then
    raise exception 'Set your nickname, school and course on your profile first'; end if;
  select * into m from public.matches where ((p1 = uid and p1_done is null) or (p2 = uid and p2_done is null)) order by created_at limit 1;
  if found then
    if m.p2 = uid and m.p2_started is null then update public.matches set p2_started = now() where id = m.id; end if;
    return public.match_json(m.id);
  end if;
  if (select count(*) from public.matches where p1 = uid and p2 is null) >= 3 then
    raise exception 'You have 3 matches waiting for an opponent. Wait for one to be taken first'; end if;
  select * into m from public.matches
   where p2 is null and course = sp.course and p1 <> uid and p1_uni is distinct from sp.university and created_at > now() - interval '7 days'
   order by created_at for update skip locked limit 1;
  if found then
    update public.matches set p2 = uid, p2_nick = sp.nickname, p2_uni = sp.university, p2_started = now(), status = 'playing' where id = m.id;
    return public.match_json(m.id);
  end if;
  insert into public.matches (course, seed, p1, p1_nick, p1_uni, qbank)
  values (sp.course, floor(random() * 2000000000)::int, uid, sp.nickname, sp.university,
          case when p_qbank ~ '^[0-9a-f]{12}$' then p_qbank end) returning * into m;
  return public.match_json(m.id);
end $function$
;

CREATE OR REPLACE FUNCTION public.match_json(p_id uuid)
 RETURNS json
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select json_build_object('id', m.id, 'course', m.course, 'seed', m.seed, 'n', m.n, 'secs', m.secs, 'status', m.status, 'created_at', m.created_at, 'qbank', m.qbank,
    'me_done', case when m.p1 = auth.uid() then m.p1_done is not null else m.p2_done is not null end,
    'me_score', case when m.p1 = auth.uid() then m.p1_score else m.p2_score end,
    'me_secs', case when m.p1 = auth.uid() then m.p1_secs else m.p2_secs end,
    'opp_nick', case when m.p1 = auth.uid() then m.p2_nick else m.p1_nick end,
    'opp_uni', case when m.p1 = auth.uid() then m.p2_uni else m.p1_uni end,
    'opp_done', case when m.p1 = auth.uid() then m.p2_done is not null else m.p1_done is not null end,
    'opp_score', case when (case when m.p1 = auth.uid() then m.p1_done else m.p2_done end) is null then null
                      when m.p1 = auth.uid() then m.p2_score else m.p1_score end,
    'opp_secs', case when (case when m.p1 = auth.uid() then m.p1_done else m.p2_done end) is null then null
                      when m.p1 = auth.uid() then m.p2_secs else m.p1_secs end,
    'result', case when m.status <> 'done' then null when m.winner is null then 'draw' when m.winner = auth.uid() then 'win' else 'loss' end)
  from public.matches m where m.id = p_id and auth.uid() in (m.p1, m.p2);
$function$
;

CREATE OR REPLACE FUNCTION public.submit_match_srv(p_user uuid, p_id uuid, p_score integer)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare m public.matches; s int; d date := (now() at time zone 'Africa/Lagos')::date;
begin
  select * into m from public.matches where id = p_id and p_user in (p1, p2) for update;
  if not found then raise exception 'Match not found'; end if;
  if p_score < 0 or p_score > m.n then raise exception 'Score out of range'; end if;
  if m.p1 = p_user then
    if m.p1_done is not null then raise exception 'You have already played this match'; end if;
    s := least(extract(epoch from now() - m.p1_started)::int, 3600);
    update public.matches set p1_score = p_score, p1_secs = s, p1_done = now() where id = p_id returning * into m;
  else
    if m.p2_done is not null then raise exception 'You have already played this match'; end if;
    s := least(extract(epoch from now() - coalesce(m.p2_started, now()))::int, 3600);
    update public.matches set p2_score = p_score, p2_secs = s, p2_done = now() where id = p_id returning * into m;
  end if;
  insert into public.activity (user_id, kind, ref, points, day) values (p_user, 'match', p_id::text || '-play', 5, d) on conflict do nothing;
  if m.p1_done is not null and m.p2_done is not null then
    update public.matches set status = 'done', winner = case
      when p1_score > p2_score then p1 when p2_score > p1_score then p2
      when p1_secs < p2_secs then p1 when p2_secs < p1_secs then p2 else null end
    where id = p_id returning * into m;
    if m.winner is not null then
      insert into public.activity (user_id, kind, ref, points, day) values (m.winner, 'match', p_id::text || '-win', 15, d) on conflict do nothing;
    else
      insert into public.activity (user_id, kind, ref, points, day) values (m.p1, 'match', p_id::text || '-draw', 5, d), (m.p2, 'match', p_id::text || '-draw', 5, d) on conflict do nothing;
    end if;
  end if;
end $function$
;

revoke execute on function public.submit_match_srv(uuid, uuid, int) from public, anon, authenticated;
revoke execute on function public.submit_match(uuid, int) from authenticated;


-- ==== Partner requests, notifications, mentor sign-up and booking, nickname filter ====
-- Partner requests, in-app notifications, real mentor sign-up and booking, nickname filter

-- 1. Nickname filter -----------------------------------------------------------
create or replace function public.is_rude(t text) returns boolean
language plpgsql immutable set search_path = public as $$
declare s text; sq text; sq2 text; w text; tok text;
  subs text[] := array['fuck','fuk','fck','fvck','phuck','bullshit','shithead','dipshit','bitch','cunt','nigger','nigga','faggot','whore','slut','pussy','asshole','bastard',
    'motherf','rapist','porn','penis','vagina','wanker','retard','ashawo','werey','oloshi','olosho','dickhead','bollock','twat',
    'boobs','horny','getinteam','getinadmin','getinsupport','moderator'];
  words text[] := array['shit','shits','shitty','shite','ass','arse','dick','cock','tit','tits','sex','ode','mugu','mumu','olodo','ewu','fool','idiot','stupid',
    'dumb','hoe','fag','cum','admin','getin','support','staff','nude','prick'];
begin
  if t is null or btrim(t) = '' then return false; end if;
  s := translate(lower(t), '013457@$!|', 'oieastasii');
  sq := regexp_replace(s, '[^a-z]', '', 'g');
  sq2 := regexp_replace(sq, '(.)\1+', '\1', 'g');
  foreach w in array subs loop
    if position(w in sq) > 0 or position(w in sq2) > 0 then return true; end if;
  end loop;
  foreach tok in array regexp_split_to_array(btrim(regexp_replace(s, '[^a-z]+', ' ', 'g')), ' ') loop
    if tok = any(words) or regexp_replace(tok, '(.)\1+', '\1', 'g') = any(words) then return true; end if;
  end loop;
  return false;
end $$;

create or replace function public.student_profiles_guard() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if (tg_op = 'INSERT' or new.nickname is distinct from old.nickname) and public.is_rude(new.nickname) then
    raise exception 'NICKNAME_NOT_ALLOWED';
  end if;
  if (tg_op = 'INSERT' or new.handle is distinct from old.handle) and public.is_rude(replace(coalesce(new.handle, ''), '-', ' ')) then
    raise exception 'HANDLE_NOT_ALLOWED';
  end if;
  if tg_op = 'INSERT' then
    if not public.is_admin() then new.verified := '[]'::jsonb; end if;
  elsif not public.is_admin() then
    new.verified := old.verified;
  end if;
  new.verified := coalesce((select jsonb_agg(v) from jsonb_array_elements_text(new.verified) v
    where v in (select public.xp_key(e) from jsonb_array_elements(new.experience) e)), '[]'::jsonb);
  return new;
end $$;

-- 2. Notifications -------------------------------------------------------------
create table if not exists public.notifications (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  kind text not null check (char_length(kind) <= 30),
  title text not null check (char_length(title) <= 120),
  body text check (char_length(body) <= 300),
  link text check (link is null or (link ~ '^#/' and char_length(link) <= 100)),
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists notifications_user_idx on public.notifications (user_id, created_at desc);
alter table public.notifications enable row level security;
drop policy if exists "students read their own notifications" on public.notifications;
create policy "students read their own notifications" on public.notifications
  for select to authenticated using (user_id = (select auth.uid()));

create or replace function public.notify(p_user uuid, p_kind text, p_title text, p_body text, p_link text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if p_user is null then return; end if;
  insert into public.notifications (user_id, kind, title, body, link)
    values (p_user, p_kind, left(p_title, 120), left(p_body, 300), p_link);
  delete from public.notifications where user_id = p_user and created_at < now() - interval '90 days';
end $$;

create or replace function public.notify_admins(p_kind text, p_title text, p_body text, p_link text)
returns void language plpgsql security definer set search_path = public as $$
declare a uuid;
begin
  for a in select user_id from public.admins loop
    perform public.notify(a, p_kind, p_title, p_body, p_link);
  end loop;
end $$;

create or replace function public.my_notifications(p_limit int default 30)
returns json language sql stable security definer set search_path = public as $$
  select json_build_object(
    'unread', (select count(*) from public.notifications where user_id = auth.uid() and read_at is null),
    'items', coalesce((select json_agg(json_build_object('id', id, 'kind', kind, 'title', title, 'body', body, 'link', link,
        'read', read_at is not null, 'at', created_at) order by created_at desc)
      from (select * from public.notifications where user_id = auth.uid() order by created_at desc
            limit least(greatest(coalesce(p_limit, 30), 1), 50)) n), '[]'::json));
$$;

create or replace function public.mark_notifications_read(p_ids bigint[] default null)
returns void language sql security definer set search_path = public as $$
  update public.notifications set read_at = now()
  where user_id = auth.uid() and read_at is null and (p_ids is null or id = any(p_ids));
$$;

-- 3. Partner requests (the "Partner with GetIN" form) -------------------------
create table if not exists public.partner_requests (
  id bigint generated always as identity primary key,
  name text not null check (char_length(name) between 2 and 80),
  role text check (char_length(role) <= 80),
  university text not null check (char_length(university) between 2 and 120),
  faculty text check (char_length(faculty) <= 120),
  email text not null check (email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' and char_length(email) <= 120),
  phone text check (char_length(phone) <= 30),
  students int check (students between 0 and 200000),
  message text check (char_length(message) <= 1000),
  status text not null default 'new' check (status in ('new','contacted','meeting','signed','closed')),
  admin_note text check (char_length(admin_note) <= 500),
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now()
);
alter table public.partner_requests enable row level security;
-- no policies: the form and the admin tab use the functions below

create or replace function public.submit_partner_request(p jsonb)
returns void language plpgsql security definer set search_path = public as $$
declare em text := lower(btrim(coalesce(p->>'email', '')));
begin
  if (select count(*) from public.partner_requests where lower(email) = em and created_at > now() - interval '1 day') >= 3
     or (select count(*) from public.partner_requests where created_at > now() - interval '1 hour') >= 30 then
    raise exception 'We already have your request. We’ll be in touch soon.';
  end if;
  insert into public.partner_requests (name, role, university, faculty, email, phone, students, message)
  values (btrim(p->>'name'), nullif(btrim(coalesce(p->>'role', '')), ''), btrim(p->>'university'),
    nullif(btrim(coalesce(p->>'faculty', '')), ''), em, nullif(btrim(coalesce(p->>'phone', '')), ''),
    nullif(regexp_replace(coalesce(p->>'students', ''), '\D', '', 'g'), '')::int, nullif(btrim(coalesce(p->>'message', '')), ''));
end $$;

create or replace function public.admin_partner_requests()
returns json language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Admins only'; end if;
  return coalesce((select json_agg(to_jsonb(r) - 'created_by' order by r.created_at desc) from public.partner_requests r), '[]'::json);
end $$;

create or replace function public.admin_set_partner(p_id bigint, p_status text, p_note text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Admins only'; end if;
  update public.partner_requests set status = p_status, admin_note = nullif(btrim(coalesce(p_note, '')), '') where id = p_id;
  if not found then raise exception 'Request not found'; end if;
end $$;

-- 4. Mentors: sign-up, approval and booking ----------------------------------
alter table public.mentors add column if not exists cat text not null default 'int';
alter table public.mentors add column if not exists slots text[] not null default '{}';
alter table public.mentors add column if not exists updated_at timestamptz not null default now();
alter table public.mentors drop constraint if exists mentors_cat_check;
alter table public.mentors add constraint mentors_cat_check check (cat in ('cv','int','siwes'));
alter table public.mentors drop constraint if exists mentors_slots_check;
alter table public.mentors add constraint mentors_slots_check check (cardinality(slots) <= 10);

drop policy if exists "mentors: apply as yourself" on public.mentors;
drop policy if exists "mentors: edit own" on public.mentors;

create or replace function public.mentors_keep_status() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.status is distinct from old.status and not public.is_admin()
     and not (auth.uid() = old.id and ((old.status = 'rejected' and new.status = 'pending')
          or (old.status in ('approved','paused') and new.status in ('approved','paused')))) then
    new.status := old.status;
  end if;
  return new;
end $$;

alter table public.session_requests alter column mentor_id drop not null;
alter table public.session_requests alter column requested_time drop not null;
alter table public.session_requests add column if not exists mentor_key text;
alter table public.session_requests add column if not exists slot_at timestamptz;
alter table public.session_requests add column if not exists topic text;
alter table public.session_requests add column if not exists contact text;
alter table public.session_requests add column if not exists reply text;
alter table public.session_requests add column if not exists updated_at timestamptz not null default now();
alter table public.session_requests drop constraint if exists session_requests_who_check;
alter table public.session_requests add constraint session_requests_who_check
  check ((mentor_id is null) <> (mentor_key is null));
alter table public.session_requests drop constraint if exists session_requests_len_check;
alter table public.session_requests add constraint session_requests_len_check check (
  char_length(coalesce(topic, '')) <= 80 and char_length(coalesce(note, '')) <= 500
  and char_length(coalesce(contact, '')) <= 120 and char_length(coalesce(reply, '')) <= 300);
create unique index if not exists session_requests_slot_key on public.session_requests
  (coalesce(mentor_id::text, mentor_key), slot_at) where status in ('requested','confirmed');
create index if not exists session_requests_student_idx on public.session_requests (student_id);
create index if not exists session_requests_mentor_idx on public.session_requests (mentor_id);

drop policy if exists "requests: student creates" on public.session_requests;
drop policy if exists "requests: both sides read" on public.session_requests;
drop policy if exists "requests: both sides update" on public.session_requests;
drop trigger if exists requests_check_status on public.session_requests;
-- no policies: the student's contact is shown to the mentor only after they confirm

alter table public.activity drop constraint if exists activity_kind_check;
alter table public.activity add constraint activity_kind_check check (kind in
  ('visit','mock_interview','cv_check','application','match','peer_mock','peer_mentor','mentor_session','mentor_given'));

-- Founding mentors (on the site before mentor accounts existed) and their weekly times, Lagos time, 0 = Sunday
create or replace function public.founding_slots(p_key text) returns text[] language sql immutable as $$
  select case when p_key in ('tunde','kelechi','femi','ada','kehinde')
    then array['6-10:00','0-17:00','1-16:00','3-18:00','4-19:00'] else null end;
$$;

create or replace function public.slot_code(p_at timestamptz) returns text language sql immutable as $$
  select extract(dow from p_at at time zone 'Africa/Lagos')::int || '-' || to_char(p_at at time zone 'Africa/Lagos', 'HH24:MI');
$$;

create or replace function public.apply_mentor(p jsonb)
returns text language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); sl text[]; st text; cur text;
begin
  if uid is null then raise exception 'Log in first'; end if;
  sl := coalesce((select array_agg(distinct x) from jsonb_array_elements_text(coalesce(p->'slots', '[]'::jsonb)) x), '{}');
  if cardinality(sl) = 0 then raise exception 'Pick at least one weekly time'; end if;
  if cardinality(sl) > 10 then raise exception 'Pick at most 10 weekly times'; end if;
  if exists (select 1 from unnest(sl) x where x !~ '^[0-6]-([01][0-9]|2[0-3]):(00|30)$') then raise exception 'Invalid time'; end if;
  if char_length(btrim(coalesce(p->>'name', ''))) < 2 then raise exception 'Add your full name'; end if;
  if char_length(btrim(coalesce(p->>'company', ''))) < 2 then raise exception 'Add where you interned'; end if;
  if public.is_rude(p->>'name') or public.is_rude(p->>'bio') or public.is_rude(p->>'focus') then
    raise exception 'Please remove offensive words';
  end if;
  if coalesce(p->>'linkedin', '') <> '' and (p->>'linkedin') !~ '^https://([a-z]+\.)?linkedin\.com/' then
    raise exception 'Use your LinkedIn profile link (https://linkedin.com/in/...)';
  end if;
  if coalesce(p->>'booking_link', '') <> '' and (p->>'booking_link') !~ '^https://' then
    raise exception 'Your meeting link must start with https://';
  end if;
  select status into cur from public.mentors where id = uid;
  st := case when cur is null then 'pending' when cur = 'rejected' then 'pending'
             when cur in ('approved','paused') then case when coalesce((p->>'paused')::boolean, false) then 'paused' else 'approved' end
             else cur end;
  insert into public.mentors as m (id, name, university, course, company, intern_year, linkedin, focus, bio, booking_link, cat, slots, status, updated_at)
  values (uid, left(btrim(p->>'name'), 80), left(nullif(btrim(coalesce(p->>'university', '')), ''), 120), left(nullif(btrim(coalesce(p->>'course', '')), ''), 80),
    left(btrim(p->>'company'), 80), left(regexp_replace(coalesce(p->>'year', ''), '\D', '', 'g'), 4), nullif(btrim(coalesce(p->>'linkedin', '')), ''),
    array_remove(array[left(nullif(btrim(coalesce(p->>'focus', '')), ''), 80)], null), left(nullif(btrim(coalesce(p->>'bio', '')), ''), 400),
    nullif(btrim(coalesce(p->>'booking_link', '')), ''), case when p->>'cat' in ('cv','int','siwes') then p->>'cat' else 'int' end, sl, st, now())
  on conflict (id) do update set name = excluded.name, university = excluded.university, course = excluded.course, company = excluded.company,
    intern_year = excluded.intern_year, linkedin = excluded.linkedin, focus = excluded.focus, bio = excluded.bio, booking_link = excluded.booking_link,
    cat = excluded.cat, slots = excluded.slots, status = excluded.status, updated_at = now();
  return st;
end $$;

create or replace function public.my_mentor()
returns json language sql stable security definer set search_path = public as $$
  select to_json(m) from public.mentors m where m.id = auth.uid();
$$;

create or replace function public.list_mentors()
returns json language sql stable security definer set search_path = public as $$
  select json_build_object(
    'mentors', coalesce((select json_agg(json_build_object('id', m.id, 'name', m.name, 'university', m.university, 'course', m.course,
        'company', m.company, 'year', m.intern_year, 'linkedin', m.linkedin, 'focus', m.focus[1], 'bio', m.bio, 'cat', m.cat,
        'slots', m.slots, 'photo', m.photo_url) order by m.created_at) from public.mentors m where m.status = 'approved'), '[]'::json),
    'taken', coalesce((select json_object_agg(k, ts) from (select coalesce(mentor_id::text, mentor_key) k, json_agg(slot_at) ts
        from public.session_requests where status in ('requested','confirmed') and slot_at > now() group by 1) z), '{}'::json));
$$;

create or replace function public.book_mentor(p_mentor uuid, p_key text, p_at timestamptz, p_topic text, p_note text, p_contact text)
returns bigint language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); sl text[]; nid bigint;
begin
  if uid is null then raise exception 'Log in first'; end if;
  if (p_mentor is null) = (p_key is null) then raise exception 'Pick a mentor'; end if;
  if p_mentor = uid then raise exception 'You can’t book yourself'; end if;
  if p_mentor is not null then
    select slots into sl from public.mentors where id = p_mentor and status = 'approved';
    if sl is null then raise exception 'This mentor isn’t taking sessions right now'; end if;
  else
    sl := public.founding_slots(p_key);
    if sl is null then raise exception 'Mentor not found'; end if;
  end if;
  if p_at < now() + interval '2 hours' or p_at > now() + interval '22 days' or extract(second from p_at) <> 0
     or not (public.slot_code(p_at) = any(sl)) then
    raise exception 'That time isn’t available. Pick another.';
  end if;
  if char_length(btrim(coalesce(p_contact, ''))) < 5 then raise exception 'Add a phone number or email the mentor can reach you on'; end if;
  if (select count(*) from public.session_requests where student_id = uid and status in ('requested','confirmed') and slot_at > now()) >= 3 then
    raise exception 'You already have 3 upcoming sessions. Cancel one to book another.';
  end if;
  begin
    insert into public.session_requests (student_id, mentor_id, mentor_key, slot_at, requested_time, topic, note, contact)
    values (uid, p_mentor, p_key, p_at, to_char(p_at at time zone 'Africa/Lagos', 'Dy DD Mon, HH24:MI'),
      left(nullif(btrim(coalesce(p_topic, '')), ''), 80), left(nullif(btrim(coalesce(p_note, '')), ''), 500), left(btrim(p_contact), 120))
    returning id into nid;
  exception when unique_violation then
    raise exception 'Someone just booked that time. Pick another.';
  end;
  return nid;
end $$;

create or replace function public.session_json(s public.session_requests, p_side text)
returns json language sql stable security definer set search_path = public as $$
  select json_build_object('id', s.id, 'mentor_id', s.mentor_id, 'mentor_key', s.mentor_key,
    'mentor_name', (select name from public.mentors where id = s.mentor_id), 'slot_at', s.slot_at, 'topic', s.topic, 'note', s.note,
    'status', s.status, 'reply', case when s.status in ('confirmed','done','declined') then s.reply end, 'created_at', s.created_at,
    'student', case when p_side <> 'student' then (select json_build_object('name', coalesce(nullif(sp.full_name, ''), sp.nickname, 'A GetIN student'),
        'university', sp.university, 'course', sp.course, 'level', sp.level) from (select 1) one
        left join public.student_profiles sp on sp.id = s.student_id) end,
    'contact', case when p_side = 'admin' or (p_side = 'mentor' and s.status in ('confirmed','done')) then s.contact end,
    'email', case when p_side = 'admin' then (select email from auth.users where id = s.student_id) end);
$$;

create or replace function public.my_sessions()
returns json language sql stable security definer set search_path = public as $$
  select json_build_object(
    'mine', coalesce((select json_agg(public.session_json(s, 'student') order by s.slot_at desc)
      from (select * from public.session_requests where student_id = auth.uid() order by slot_at desc limit 30) s), '[]'::json),
    'incoming', coalesce((select json_agg(public.session_json(s, 'mentor') order by s.slot_at)
      from (select * from public.session_requests where mentor_id = auth.uid() and slot_at > now() - interval '30 days' order by slot_at limit 50) s), '[]'::json),
    'mentor', (select status from public.mentors where id = auth.uid()));
$$;

create or replace function public.cancel_session(p_id bigint)
returns void language plpgsql security definer set search_path = public as $$
declare r public.session_requests;
begin
  select * into r from public.session_requests where id = p_id and student_id = auth.uid() for update;
  if not found then raise exception 'Session not found'; end if;
  if r.status = 'requested' or (r.status = 'confirmed' and r.slot_at > now() + interval '2 hours') then
    update public.session_requests set status = 'cancelled', updated_at = now() where id = p_id;
  elsif r.status = 'confirmed' then raise exception 'It’s less than 2 hours to the session. Message your mentor instead.';
  else raise exception 'This session can’t be cancelled';
  end if;
end $$;

create or replace function public.mentor_session_action(p_id bigint, p_action text, p_reply text)
returns void language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); r public.session_requests; d date := (now() at time zone 'Africa/Lagos')::date;
  rp text := nullif(btrim(coalesce(p_reply, '')), '');
begin
  select * into r from public.session_requests where id = p_id for update;
  if not found or not ((r.mentor_id is not null and r.mentor_id = uid) or (r.mentor_key is not null and public.is_admin())) then
    raise exception 'Session not found';
  end if;
  if p_action = 'confirm' and r.status = 'requested' then
    if char_length(coalesce(rp, '')) < 3 then raise exception 'Add how to meet, for example a Google Meet link'; end if;
    update public.session_requests set status = 'confirmed', reply = left(rp, 300), updated_at = now() where id = p_id;
  elsif p_action = 'decline' and r.status in ('requested','confirmed') then
    update public.session_requests set status = 'declined', reply = left(rp, 300), updated_at = now() where id = p_id;
  elsif p_action = 'done' and r.status = 'confirmed' and r.slot_at < now() then
    update public.session_requests set status = 'done', updated_at = now() where id = p_id;
    insert into public.activity (user_id, kind, ref, points, day) values (r.student_id, 'mentor_session', p_id::text, 15, d)
      on conflict do nothing;
    if r.mentor_id is not null then
      insert into public.activity (user_id, kind, ref, points, day) values (r.mentor_id, 'mentor_given', p_id::text, 25, d)
        on conflict do nothing;
    end if;
  else raise exception 'That can’t be done now';
  end if;
end $$;

create or replace function public.admin_mentors()
returns json language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Admins only'; end if;
  return json_build_object(
    'mentors', coalesce((select json_agg(to_jsonb(m) || jsonb_build_object('email', u.email,
        'sessions', (select count(*) from public.session_requests s where s.mentor_id = m.id and s.status in ('confirmed','done')))
      order by (m.status = 'pending') desc, m.created_at desc) from public.mentors m join auth.users u on u.id = m.id), '[]'::json),
    'founding', coalesce((select json_agg(public.session_json(s, 'admin') order by s.slot_at)
      from public.session_requests s where s.mentor_key is not null and s.slot_at > now() - interval '30 days'), '[]'::json));
end $$;

create or replace function public.admin_set_mentor(p_id uuid, p_status text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Admins only'; end if;
  update public.mentors set status = p_status, updated_at = now() where id = p_id;
  if not found then raise exception 'Mentor not found'; end if;
end $$;

-- 5. Notification triggers ----------------------------------------------------
create or replace function public.trg_peer_notify() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    perform public.notify(new.to_id, 'peer_request', 'New mini mock interview request',
      'A student preparing for ' || new.company || ' wants to practise with you.', '#/requests');
  elsif new.status is distinct from old.status then
    if new.status = 'accepted' then
      perform public.notify(new.from_id, 'peer_accepted', 'Your mock interview request was accepted', coalesce(new.reply, 'Open it to see the time and how to meet.'), '#/requests');
    elsif new.status = 'declined' then
      perform public.notify(new.from_id, 'peer_declined', 'Your mock interview request was declined', 'Try another ex-intern from ' || new.company || '.', '#/exinterns');
    elsif new.status = 'cancelled' then
      perform public.notify(new.to_id, 'peer_cancelled', 'A mock interview request was cancelled', 'The student cancelled their ' || new.company || ' request.', '#/requests');
    end if;
  end if;
  return null;
end $$;
drop trigger if exists peer_notify on public.peer_requests;
create trigger peer_notify after insert or update on public.peer_requests for each row execute function public.trg_peer_notify();

create or replace function public.trg_session_notify() returns trigger
language plpgsql security definer set search_path = public as $$
declare t text := to_char(new.slot_at at time zone 'Africa/Lagos', 'Dy DD Mon, FMHH12:MI am');
begin
  if tg_op = 'INSERT' then
    if new.mentor_id is not null then
      perform public.notify(new.mentor_id, 'session_request', 'New session request for ' || t, coalesce(new.topic, 'A student wants a 45-minute session.'), '#/mentor');
    else
      perform public.notify_admins('founding_session', 'Session request for a founding mentor', new.mentor_key || ' · ' || t, '#/admin');
    end if;
  elsif new.status is distinct from old.status then
    if new.status = 'confirmed' then
      perform public.notify(new.student_id, 'session_confirmed', 'Session confirmed for ' || t, coalesce(new.reply, ''), '#/mentors');
    elsif new.status = 'declined' then
      perform public.notify(new.student_id, 'session_declined', 'Your session for ' || t || ' was declined', coalesce(new.reply, 'Pick another time or mentor.'), '#/mentors');
    elsif new.status = 'cancelled' then
      if new.mentor_id is not null then
        perform public.notify(new.mentor_id, 'session_cancelled', 'Session for ' || t || ' was cancelled', 'The student cancelled it.', '#/mentor');
      else
        perform public.notify_admins('founding_session', 'Founding mentor session cancelled', new.mentor_key || ' · ' || t, '#/admin');
      end if;
    end if;
  end if;
  return null;
end $$;
drop trigger if exists session_notify on public.session_requests;
create trigger session_notify after insert or update on public.session_requests for each row execute function public.trg_session_notify();

create or replace function public.trg_mentor_notify() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' or (new.status = 'pending' and old.status is distinct from 'pending') then
    perform public.notify_admins('mentor_applied', 'New mentor application', new.name || ' · ex-' || new.company, '#/admin');
  end if;
  if tg_op = 'UPDATE' and new.status is distinct from old.status then
    if new.status = 'approved' and old.status = 'pending' then
      perform public.notify(new.id, 'mentor_approved', 'You’re now a GetIN mentor', 'Students can book your weekly times.', '#/mentor');
    elsif new.status = 'rejected' then
      perform public.notify(new.id, 'mentor_rejected', 'Your mentor application wasn’t approved', 'Check your details and apply again.', '#/mentor');
    end if;
  end if;
  return null;
end $$;
drop trigger if exists mentor_notify on public.mentors;
create trigger mentor_notify after insert or update on public.mentors for each row execute function public.trg_mentor_notify();

create or replace function public.trg_verified_notify() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if jsonb_array_length(new.verified) > jsonb_array_length(old.verified) then
    perform public.notify(new.id, 'verified', 'An internship on your profile was verified', 'It now shows a verified tick.', '#/profile');
  end if;
  return null;
end $$;
drop trigger if exists verified_notify on public.student_profiles;
create trigger verified_notify after update of verified on public.student_profiles for each row execute function public.trg_verified_notify();

create or replace function public.trg_match_notify() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if old.p2 is null and new.p2 is not null then
    perform public.notify(new.p1, 'match_joined', 'You have an opponent', coalesce(new.p2_nick, 'A student') || ' from ' || coalesce(new.p2_uni, 'another school') || ' joined your match.', '#/match');
  end if;
  if new.status = 'done' and old.status is distinct from 'done' then
    perform public.notify(new.p1, 'match_done', case when new.winner = new.p1 then 'You won your match' when new.winner is null then 'Your match was a draw' else 'Match result is in' end,
      coalesce(new.p1_score, 0) || ' vs ' || coalesce(new.p2_score, 0), '#/match');
    perform public.notify(new.p2, 'match_done', case when new.winner = new.p2 then 'You won your match' when new.winner is null then 'Your match was a draw' else 'Match result is in' end,
      coalesce(new.p2_score, 0) || ' vs ' || coalesce(new.p1_score, 0), '#/match');
  end if;
  return null;
end $$;
drop trigger if exists match_notify on public.matches;
create trigger match_notify after update on public.matches for each row execute function public.trg_match_notify();

create or replace function public.trg_partner_notify() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform public.notify_admins('partner_request', 'New partner request', new.name || ' · ' || new.university, '#/admin');
  return null;
end $$;
drop trigger if exists partner_notify on public.partner_requests;
create trigger partner_notify after insert on public.partner_requests for each row execute function public.trg_partner_notify();

-- 6. Who can call what --------------------------------------------------------
revoke execute on function public.notify(uuid, text, text, text, text) from public, anon, authenticated;
revoke execute on function public.notify_admins(text, text, text, text) from public, anon, authenticated;
revoke execute on function public.session_json(public.session_requests, text) from public, anon, authenticated;
revoke execute on function public.trg_peer_notify() from public, anon, authenticated;
revoke execute on function public.trg_session_notify() from public, anon, authenticated;
revoke execute on function public.trg_mentor_notify() from public, anon, authenticated;
revoke execute on function public.trg_verified_notify() from public, anon, authenticated;
revoke execute on function public.trg_match_notify() from public, anon, authenticated;
revoke execute on function public.trg_partner_notify() from public, anon, authenticated;
revoke execute on function public.my_notifications(int) from public, anon;
revoke execute on function public.mark_notifications_read(bigint[]) from public, anon;
revoke execute on function public.admin_partner_requests() from public, anon;
revoke execute on function public.admin_set_partner(bigint, text, text) from public, anon;
revoke execute on function public.apply_mentor(jsonb) from public, anon;
revoke execute on function public.my_mentor() from public, anon;
revoke execute on function public.book_mentor(uuid, text, timestamptz, text, text, text) from public, anon;
revoke execute on function public.my_sessions() from public, anon;
revoke execute on function public.cancel_session(bigint) from public, anon;
revoke execute on function public.mentor_session_action(bigint, text, text) from public, anon;
revoke execute on function public.admin_mentors() from public, anon;
revoke execute on function public.admin_set_mentor(uuid, text) from public, anon;
grant execute on function public.my_notifications(int), public.mark_notifications_read(bigint[]), public.admin_partner_requests(),
  public.admin_set_partner(bigint, text, text), public.apply_mentor(jsonb), public.my_mentor(),
  public.book_mentor(uuid, text, timestamptz, text, text, text), public.my_sessions(), public.cancel_session(bigint),
  public.mentor_session_action(bigint, text, text), public.admin_mentors(), public.admin_set_mentor(uuid, text) to authenticated;
grant execute on function public.submit_partner_request(jsonb), public.list_mentors(), public.is_rude(text) to anon, authenticated;

-- Tidy-up applied afterwards
revoke execute on function public.student_profiles_guard() from public, anon, authenticated;
alter function public.founding_slots(text) set search_path = public;
alter function public.slot_code(timestamptz) set search_path = public;

-- ==== Opening date on found openings ====
alter table public.openings add column if not exists opens date;
alter table public.openings drop constraint if exists openings_dates_check;
alter table public.openings add constraint openings_dates_check check (opens is null or closes is null or opens <= closes);

-- ==== Company contacts (HR and careers emails shown in the Directory) ====
create table if not exists public.company_contacts (
  id bigint generated always as identity primary key,
  company text not null check (char_length(btrim(company)) between 2 and 120),
  email text check (email is null or (email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' and char_length(email) <= 160)),
  url text check (url is null or (url ~ '^https?://' and char_length(url) <= 600)),
  kind text not null default 'general' check (kind in ('careers','hr','general','person','portal')),
  person text check (char_length(person) <= 80),
  role text check (char_length(role) <= 80),
  location text check (char_length(location) <= 120),
  note text check (char_length(note) <= 300),
  is_public boolean not null default false,
  source text check (char_length(source) <= 80),
  added_by uuid default auth.uid() references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (email is not null or url is not null)
);
create unique index if not exists company_contacts_uniq on public.company_contacts (lower(btrim(company)), lower(coalesce(email, url)));
alter table public.company_contacts enable row level security;
drop policy if exists "signed-in students read published contacts" on public.company_contacts;
drop policy if exists "admins add contacts" on public.company_contacts;
drop policy if exists "admins edit contacts" on public.company_contacts;
drop policy if exists "admins delete contacts" on public.company_contacts;
create policy "signed-in students read published contacts" on public.company_contacts
  for select to authenticated using (is_public or (select public.is_admin()));
create policy "admins add contacts" on public.company_contacts for insert to authenticated with check ((select public.is_admin()));
create policy "admins edit contacts" on public.company_contacts for update to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));
create policy "admins delete contacts" on public.company_contacts for delete to authenticated using ((select public.is_admin()));

-- ==== Dates read from adverts (filled by the career-check function) ====
alter table public.openings add column if not exists auto_opens date;
alter table public.openings add column if not exists auto_closes date;
alter table public.openings add column if not exists date_hint text check (char_length(date_hint) <= 300);
alter table public.openings add column if not exists dates_checked timestamptz;
create index if not exists openings_dates_todo on public.openings (first_seen desc) where dates_checked is null;

-- ==== Pilot feedback ====
create table if not exists public.feedback (
  id bigint generated always as identity primary key,
  user_id uuid default auth.uid() references auth.users(id) on delete set null,
  kind text not null default 'other' check (kind in ('bug','confusing','idea','other')),
  message text not null check (char_length(btrim(message)) between 3 and 2000),
  page text check (char_length(page) <= 120),
  device text check (char_length(device) <= 300),
  contact text check (char_length(contact) <= 120),
  status text not null default 'new' check (status in ('new','seen','fixed','wontfix')),
  admin_note text check (char_length(admin_note) <= 500),
  created_at timestamptz not null default now()
);
alter table public.feedback enable row level security;
-- Functions submit_feedback, admin_feedback, admin_set_feedback and trigger feedback_notify: see migration "pilot_feedback".

-- opening_apply_link_and_alerts (22 Dec 2026)
alter table public.openings add column if not exists auto_url text check (auto_url is null or (auto_url ~ '^https?://' and char_length(auto_url) <= 1000));
create or replace function public.trg_opening_notify() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.status = 'approved' and old.status is distinct from 'approved' and (new.closes is null or new.closes >= current_date) then
    insert into public.notifications (user_id, kind, title, body, link)
    select p.id, 'new_opening', left('New opening: ' || coalesce(c.name || ' · ', '') || new.title, 120),
      left(case when new.opens is not null and new.opens > current_date then 'Opens ' || to_char(new.opens, 'FMDD Mon YYYY')
                when new.closes is not null then 'Closes ' || to_char(new.closes, 'FMDD Mon YYYY') else 'Apply early: no closing date' end
           || '. It fits your course and level.', 300), '#/internships'
    from public.profiles p left join public.companies c on c.id = new.company_id
    where (coalesce(cardinality(new.courses), 0) = 0 or p.data->'user'->>'course' = any(new.courses))
      and (coalesce(cardinality(new.levels), 0) = 0 or regexp_replace(coalesce(p.data->'user'->>'level', ''), '\D', '', 'g') = any(new.levels))
      and not exists (select 1 from public.admins a where a.user_id = p.id);
  end if;
  return null;
end $$;
drop trigger if exists opening_notify on public.openings;
create trigger opening_notify after update of status on public.openings for each row execute function public.trg_opening_notify();
revoke execute on function public.trg_opening_notify() from public, anon, authenticated;

-- opening_link_confirmation (22 Dec 2026)
alter table public.openings
  add column if not exists link_status text check (link_status is null or link_status in ('unchecked','live','live_unsure','generic','closed','gone','blocked','error')),
  add column if not exists link_title text check (link_title is null or char_length(link_title) <= 300),
  add column if not exists link_location text check (link_location is null or char_length(link_location) <= 300),
  add column if not exists link_checked timestamptz;
create index if not exists openings_link_checked_idx on public.openings (link_checked) where status = 'approved';

-- deadline_reminders (22 Dec 2026): daily at 07:11 Lagos time, see migration deadline_reminders for the full function
-- table public.reminder_log (user_id, opening_id, kind in closes_3/closes_1/opens_today), RLS on, no policies
-- function public.send_deadline_reminders() security definer, execute revoked from public/anon/authenticated
-- cron: getin-deadline-reminders '11 6 * * *'

-- follow_up_nudges (22 Dec 2026): table public.app_nudges (user_id, app_id), RLS on, no policies;
-- function public.send_follow_up_nudges() (security definer, execute revoked), run daily by getin-deadline-reminders.
-- Applications stored in profiles.data.apps now carry at (ISO time), co and role.

-- admin_pilot_stats(p_school text) (22 Dec 2026): admin-only aggregate counts for university pilot reports; no personal data returned.

-- ===== CV builder: saved to the account, mentor reviews, AI tailoring (migrations cv_builder_account_review_ai, cv_functions_logged_in_only) =====
-- cvs(user_id pk, data jsonb, updated_at): each student's CV (main + tailored copies in data.ver). RLS: own row only.
-- session_requests.cv / cv_review / cv_reviewed_at: a snapshot of the CV shared with one booked session, and the mentor's notes.
-- share_cv(p_id, p_cv): student shares a CV with their own requested/confirmed session; notifies the mentor (or admins for founding mentors).
-- session_cv(p_id): the student, the session's mentor, or an admin (founding mentors) reads the shared CV and notes.
-- save_cv_review(p_id, p_review): the mentor (or admin) saves notes per section; notifies the student.
-- my_cv_reviews(): the student's latest notes.  session_json() now includes cv/reviewed flags.
-- activity kind 'cv_built': 20 points once, only if a CV is saved to the account.
-- ai_usage + ai_take(p_limit): daily cap for the cv-tailor edge function (5 a day).
-- Edge function cv-tailor (supabase/cv-tailor/index.ts) needs the ANTHROPIC_API_KEY secret; without it the site uses its keyword matcher.

-- 2026-12-23: an opening found on an opportunity site (source 'feed') and filed under a company
-- is not on that company's own careers page, so a careers-page check must not mark it gone.
create or replace function public.openings_keep_feed_alive()
returns trigger language plpgsql set search_path = public as $$
begin
  -- feeds only list their newest posts: dropping out of one is not closing
  if new.source = 'feed' and new.gone_at is not null and old.gone_at is null then
    new.gone_at := null;
  end if;
  return new;
end $$;
drop trigger if exists openings_keep_feed_alive on public.openings;
create trigger openings_keep_feed_alive before update of gone_at on public.openings
  for each row execute function public.openings_keep_feed_alive();
revoke all on function public.openings_keep_feed_alive() from public, anon, authenticated;

-- curated_listing_reopen_alerts (23 Dec 2026): listing_state(job_id pk, co, role, status open|closed, label, updated_at),
-- RLS on, no API access. Trigger listing_reopened: when a curated listing goes closed -> open, every profile whose
-- data.alerts contains that job_id gets a 'reopened' notification. Keep it in sync with index.html by running
-- tools/sync_listings.py and pasting its SQL into the SQL editor after changing a curated listing.
-- 23. Usage events: which pages and features signed-in students use, so the team can see what helps.
--     No message contents. Kept 90 days. Deleted with the account. Only admins can read totals.
create table if not exists public.usage_events (
  id bigserial primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  kind text not null,
  ref text not null default '',
  day date not null default ((now() at time zone 'Africa/Lagos')::date),
  created_at timestamptz not null default now(),
  unique (user_id, kind, ref, day)
);
alter table public.usage_events enable row level security;
revoke all on public.usage_events from anon, authenticated;
create index if not exists usage_events_day on public.usage_events (day);

create or replace function public.log_usage(p_kind text, p_ref text default '')
returns void language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); d date := (now() at time zone 'Africa/Lagos')::date; n int;
begin
  if uid is null then return; end if;
  if p_kind not in ('page','save','alert_on','test_start','test_done','apply_click','cv_open','mock_start','profile_done','gs_hide','search','filter','pulse','apply_yes','apply_notyet') then return; end if;
  select count(*) into n from public.usage_events where user_id = uid and day = d;
  if n >= 200 then return; end if;
  insert into public.usage_events (user_id, kind, ref, day)
  values (uid, p_kind, left(regexp_replace(coalesce(p_ref, ''), '[^a-zA-Z0-9_/:-]', '', 'g'), 60), d)
  on conflict do nothing;
end $$;
revoke execute on function public.log_usage(text, text) from public, anon;
grant execute on function public.log_usage(text, text) to authenticated;

create or replace function public.admin_usage(p_days int default 7)
returns json language plpgsql stable security definer set search_path = public as $$
declare since date := (now() at time zone 'Africa/Lagos')::date - greatest(1, least(p_days, 90)) + 1; r json;
begin
  if not public.is_admin() then raise exception 'not allowed'; end if;
  with ev as (select * from public.usage_events e where e.day >= since
                and not exists (select 1 from public.admins a where a.user_id = e.user_id)),
  su as (select id from auth.users u where (u.created_at at time zone 'Africa/Lagos')::date >= since
           and not exists (select 1 from public.admins a where a.user_id = u.id))
  select json_build_object(
    'since', since,
    'signups', (select count(*) from su),
    'active', (select count(distinct user_id) from ev),
    'returned', (select count(*) from (select user_id from ev group by 1 having count(distinct day) > 1) x),
    'funnel', json_build_object(
      'internships', (select count(distinct user_id) from ev where kind = 'page' and ref = 'internships'),
      'save', (select count(distinct user_id) from ev where kind = 'save'),
      'alert_on', (select count(distinct user_id) from ev where kind = 'alert_on'),
      'apply_click', (select count(distinct user_id) from ev where kind = 'apply_click'),
      'test_start', (select count(distinct user_id) from ev where kind = 'test_start'),
      'test_done', (select count(distinct user_id) from ev where kind = 'test_done'),
      'cv_open', (select count(distinct user_id) from ev where kind = 'cv_open')),
    'pages', coalesce((select json_agg(x order by x.users desc) from (select ref, count(distinct user_id) users, count(*) times from ev where kind = 'page' group by 1) x), '[]'),
    'features', coalesce((select json_agg(x order by x.users desc) from (select kind, ref, count(distinct user_id) users, count(*) times from ev where kind <> 'page' group by 1, 2 order by 3 desc limit 40) x), '[]'),
    'days', coalesce((select json_agg(x order by x.day) from (select day, count(distinct user_id) users from ev group by 1) x), '[]')
  ) into r;
  return r;
end $$;
revoke execute on function public.admin_usage(int) from public, anon;
grant execute on function public.admin_usage(int) to authenticated;

select cron.schedule('usage-events-purge', '17 3 * * *', $$delete from public.usage_events where day < (now() at time zone 'Africa/Lagos')::date - 90$$);

-- 25 Dec 2026: fixed search_path on xp helpers (Supabase advisor)
alter function public.xp_key(jsonb) set search_path = public, pg_temp;
alter function public.xp_with_ticks(jsonb, jsonb) set search_path = public, pg_temp;
