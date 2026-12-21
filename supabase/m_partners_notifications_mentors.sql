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
