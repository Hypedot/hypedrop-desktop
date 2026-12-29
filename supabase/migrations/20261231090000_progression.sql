-- HypeDrop Studio: XP, daily quest leaderboard and clip highlights.
-- Run once in the Supabase SQL editor, after 20261230120000_harden_public_rls.sql. Safe to run again.
-- Nobody can write to these tables directly: everything goes through the functions below,
-- so the server decides who you are, what a quest is worth, and that it counts once a day.

-- XP -------------------------------------------------------------------------------------------
-- Clients still cannot write xp, hype_points or Pro themselves. The rule now looks at who really runs
-- the update instead of who is signed in: with auth.role(), the server's own functions (award_xp below,
-- claim_quest_reward, redeem_reward) were also stopped whenever a player called them.
create or replace function public.profiles_protect_privileged_columns()
returns trigger language plpgsql set search_path = '' as $$
begin
  if current_user not in ('anon', 'authenticated') then return new; end if;
  new.is_pro := old.is_pro;
  new.pro_expires_at := old.pro_expires_at;
  new.xp := old.xp;
  new.hype_points := old.hype_points;
  return new;
end $$;

create table if not exists public.daily_xp (
  user_id uuid not null references auth.users (id) on delete cascade,
  day date not null,
  xp int not null default 0,
  primary key (user_id, day)
);
alter table public.daily_xp enable row level security;
revoke all on public.daily_xp from anon, authenticated;

-- Adds XP to the caller, at most 3000 a day, and 100 HypePoints per level. Returns what was really added.
create or replace function public.award_xp(p_amount int)
returns table (granted int, xp int, level int, hype_points int, level_before int)
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
declare
  me uuid := auth.uid();
  today date := (now() at time zone 'utc')::date;
  used int;
  add int;
  old public.profiles%rowtype;
  before int;
  after int;
begin
  if me is null then raise exception 'Sign in to earn XP'; end if;
  insert into public.profiles (id) values (me) on conflict do nothing;
  select * into old from public.profiles p where p.id = me for update;
  insert into public.daily_xp (user_id, day) values (me, today) on conflict do nothing;
  select d.xp into used from public.daily_xp d where d.user_id = me and d.day = today for update;
  add := greatest(0, least(coalesce(p_amount, 0), 3000 - used));
  before := greatest(1, coalesce(old.level, 1), coalesce(old.xp, 0) / 250 + 1);
  after := greatest(before, (coalesce(old.xp, 0) + add) / 250 + 1);
  update public.daily_xp d set xp = used + add where d.user_id = me and d.day = today;
  update public.profiles p set
    xp = coalesce(old.xp, 0) + add,
    level = after,
    hype_points = coalesce(old.hype_points, 0) + (after - before) * 100
  where p.id = me;
  return query select add, coalesce(old.xp, 0)::int + add, after, coalesce(old.hype_points, 0)::int + (after - before) * 100, before;
end $$;
revoke all on function public.award_xp(int) from public, anon;
grant execute on function public.award_xp(int) to authenticated;

-- Leaderboard ----------------------------------------------------------------------------------
create table if not exists public.daily_quest_defs (
  quest_id text primary key,
  difficulty text not null check (difficulty in ('easy', 'medium', 'hard')),
  xp int not null
);
insert into public.daily_quest_defs (quest_id, difficulty, xp) values
  ('replay-1', 'easy', 40), ('record-5', 'easy', 40), ('favorite-1', 'easy', 40), ('clips-1', 'easy', 40), ('app-20', 'easy', 40),
  ('replay-on-30', 'medium', 70), ('clips-3', 'medium', 70), ('record-15', 'medium', 70), ('trim-1', 'medium', 70),
  ('replays-3', 'medium', 70), ('app-60', 'medium', 70), ('trims-2', 'medium', 70),
  ('record-45', 'hard', 120), ('publish-1', 'hard', 120), ('replays-5', 'hard', 120), ('stream-20', 'hard', 120),
  ('clips-6', 'hard', 120), ('replay-on-90', 'hard', 120)
on conflict (quest_id) do update set difficulty = excluded.difficulty, xp = excluded.xp;

-- One easy, one medium and one hard quest per person per day, at most.
create table if not exists public.daily_quest_scores (
  user_id uuid not null references auth.users (id) on delete cascade,
  day date not null,
  difficulty text not null,
  quest_id text not null references public.daily_quest_defs (quest_id),
  xp int not null,
  finished_at timestamptz not null default now(),
  primary key (user_id, day, difficulty)
);
create index if not exists daily_quest_scores_day on public.daily_quest_scores (day);

create table if not exists public.clip_hypes (
  clip_id text not null,
  user_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (clip_id, user_id)
);

alter table public.daily_quest_defs enable row level security;
alter table public.daily_quest_scores enable row level security;
alter table public.clip_hypes enable row level security;
revoke all on public.daily_quest_defs, public.daily_quest_scores, public.clip_hypes from anon, authenticated;

create or replace function public.submit_daily_quest(p_quest_id text, p_day date)
returns void language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  server_day date := (now() at time zone 'utc')::date;
begin
  if me is null then raise exception 'Sign in to join the leaderboard'; end if;
  -- Yesterday is accepted so a quest finished offline just before midnight still counts.
  if p_day is null or p_day < server_day - 1 or p_day > server_day then raise exception 'That day is closed'; end if;
  insert into public.daily_quest_scores (user_id, day, difficulty, quest_id, xp)
  select me, p_day, d.difficulty, d.quest_id, d.xp from public.daily_quest_defs d where d.quest_id = p_quest_id
  on conflict do nothing;
end $$;

-- p_range: 'today', 'week' (since Monday) or 'all'. Returns the top 25, plus your own row.
create or replace function public.get_daily_leaderboard(p_range text default 'today')
returns table (place bigint, user_id uuid, username text, level int, quests bigint, xp bigint, is_me boolean)
language sql stable security definer set search_path = '' as $$
  with span as (
    select case p_range
      when 'today' then (now() at time zone 'utc')::date
      when 'week' then date_trunc('week', now() at time zone 'utc')::date
      else date '2000-01-01' end as since
  ), days as (
    select s.user_id, s.day, count(*) as quests, sum(s.xp) + case when count(*) = 3 then 100 else 0 end as xp, max(s.finished_at) as last
    from public.daily_quest_scores s, span where s.day >= span.since
    group by s.user_id, s.day
  ), people as (
    select d.user_id, sum(d.quests)::bigint as quests, sum(d.xp)::bigint as xp, max(d.last) as last from days d group by d.user_id
  ), ranked as (
    -- With equal XP, whoever got there first is ahead.
    select row_number() over (order by p.xp desc, p.last, p.user_id) as place, p.* from people p
  )
  select r.place, r.user_id, coalesce(nullif(u.raw_user_meta_data ->> 'username', ''), 'Player'),
    -- Worked out from XP, which players cannot edit.
    (coalesce(f.xp, 0) / 250 + 1)::int, r.quests, r.xp, r.user_id = auth.uid()
  from ranked r
  join auth.users u on u.id = r.user_id
  left join public.profiles f on f.id = r.user_id
  where r.place <= 25 or r.user_id = auth.uid()
  order by r.place
$$;

-- p_range: 'day', 'week' or 'month'. The most hyped clips published in that time.
create or replace function public.get_clip_highlights(p_range text default 'week')
returns table (clip_id text, title text, creator text, video_url text, created_at timestamptz, hypes bigint, hyped_by_me boolean)
language sql stable security definer set search_path = '' as $$
  select c.id::text, c.title::text, c.creator_handle::text, c.video_url::text, c.created_at::timestamptz,
    count(h.user_id), coalesce(bool_or(h.user_id = auth.uid()), false)
  from public.clips c
  left join public.clip_hypes h on h.clip_id = c.id::text
  where c.video_url is not null
    and c.created_at >= now() - case p_range when 'day' then interval '1 day' when 'month' then interval '30 days' else interval '7 days' end
  group by c.id, c.title, c.creator_handle, c.video_url, c.created_at
  order by 6 desc, 5 desc
  limit 6
$$;

-- Adds or removes your hype. Returns whether the clip is hyped now. You cannot hype your own clip.
create or replace function public.toggle_clip_hype(p_clip_id text)
returns boolean language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid();
begin
  if me is null then raise exception 'Sign in to hype a clip'; end if;
  delete from public.clip_hypes h where h.clip_id = p_clip_id and h.user_id = me;
  if found then return false; end if;
  if not exists (select 1 from public.clips c where c.id::text = p_clip_id) then raise exception 'That clip is gone'; end if;
  if exists (select 1 from public.clips c where c.id::text = p_clip_id and c.user_id::text = me::text) then raise exception 'You cannot hype your own clip'; end if;
  insert into public.clip_hypes (clip_id, user_id) values (p_clip_id, me) on conflict do nothing;
  return true;
end $$;

revoke all on function public.submit_daily_quest(text, date), public.toggle_clip_hype(text) from public, anon;
revoke all on function public.get_daily_leaderboard(text), public.get_clip_highlights(text) from public;
grant execute on function public.submit_daily_quest(text, date), public.toggle_clip_hype(text) to authenticated;
grant execute on function public.get_daily_leaderboard(text), public.get_clip_highlights(text) to anon, authenticated;
