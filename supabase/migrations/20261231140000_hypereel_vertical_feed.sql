-- HypeReel vertical highlights and HypeTrim 9:16 exports.
-- Run once in the Supabase SQL editor. Safe to run again.

alter table if exists public.clips
  add column if not exists is_hypereel boolean not null default false;

alter table if exists public.clips
  add column if not exists aspect_ratio text not null default '16:9';

alter table if exists public.clips
  drop constraint if exists clips_hypereel_duration_check;

alter table if exists public.clips
  add constraint clips_hypereel_duration_check
  check (
    not is_hypereel
    or coalesce(duration_sec, 0) <= 60
  );

create or replace function public.clips_enforce_hypereel_duration()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.is_hypereel and coalesce(new.duration_sec, 0) > 60 then
    raise exception 'HypeReel clips must be 60 seconds or shorter';
  end if;
  return new;
end;
$$;

drop trigger if exists clips_hypereel_duration_trigger on public.clips;
create trigger clips_hypereel_duration_trigger
  before insert or update of is_hypereel, duration_sec on public.clips
  for each row execute function public.clips_enforce_hypereel_duration();

create or replace function public.get_hypereel_feed()
returns table (
  clip_id text,
  title text,
  video_url text,
  aspect_ratio text,
  duration_sec numeric,
  created_at timestamptz,
  user_id text,
  creator_handle text,
  discord_handle text,
  hypes bigint,
  hyped_by_me boolean
)
language sql stable security definer set search_path = '' as $$
  select c.id::text, c.title::text, c.video_url::text, c.aspect_ratio::text, c.duration_sec::numeric,
    c.created_at::timestamptz, c.user_id::text, c.creator_handle::text, c.discord_handle::text,
    count(h.user_id), coalesce(bool_or(h.user_id = auth.uid()), false)
  from public.clips c
  left join public.clip_hypes h on h.clip_id = c.id::text
  where c.is_hypereel
    and c.video_url is not null
    and coalesce(c.duration_sec, 0) <= 60
  group by c.id, c.title, c.video_url, c.aspect_ratio, c.duration_sec, c.created_at, c.user_id, c.creator_handle, c.discord_handle
  order by c.created_at desc
  limit 50
$$;

revoke all on function public.get_hypereel_feed() from public;
grant execute on function public.get_hypereel_feed() to anon, authenticated;

grant select (is_hypereel, aspect_ratio) on public.clips to anon, authenticated;
grant insert (is_hypereel, aspect_ratio) on public.clips to authenticated;
grant update (is_hypereel, aspect_ratio) on public.clips to authenticated;
