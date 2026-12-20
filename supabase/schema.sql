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
