-- Watchlist schema. Run once in Supabase → SQL Editor.
-- The app talks to the database only from the server (service role key),
-- so RLS is enabled with no public policies: nothing is exposed to anon clients.

create extension if not exists pg_trgm;

do $$ begin
  create type title_status as enum ('pending', 'watching', 'watched', 'dropped');
exception when duplicate_object then null; end $$;

do $$ begin
  create type media_kind as enum ('anime', 'movie', 'series', 'unknown');
exception when duplicate_object then null; end $$;

do $$ begin
  create type match_status as enum ('unprocessed', 'matched', 'needs_review', 'not_found', 'manual');
exception when duplicate_object then null; end $$;

create table if not exists public.titles (
  id                   uuid primary key default gen_random_uuid(),
  status               title_status not null default 'pending',
  kind                 media_kind   not null default 'unknown',
  format               text,

  title_display        text not null,
  title_secondary      text,
  title_romaji         text,
  title_english        text,
  title_native         text,
  title_spanish        text,
  search_text          text not null default '',

  synopsis             text,
  genres               text[] not null default '{}',
  year                 int,
  season               text,
  episodes             int,
  duration             int,
  studios              text[] not null default '{}',

  score                numeric(5,2),
  score_source         text,
  popularity           int,

  cover_url            text,
  cover_color          text,
  banner_url           text,

  source               text,
  external_id          text,
  tmdb_media_type      text,
  site_url             text,
  related_external_ids text[] not null default '{}',
  franchise_key        text,

  match_status         match_status not null default 'unprocessed',
  match_confidence     numeric(4,3),
  match_candidates     jsonb not null default '[]'::jsonb,
  search_queries       text[] not null default '{}',
  format_hint          text,
  year_hint            int,

  raw_input            text,
  seed_key             text unique,
  legacy_rating        numeric(3,1),
  legacy_votes         int,

  personal_rating      smallint check (personal_rating between 1 and 10),
  favorite             boolean not null default false,
  notes                text,
  progress             int,
  finished_at          timestamptz,
  sort_order           int,

  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now()
);

create unique index if not exists titles_source_external_uidx
  on public.titles (source, external_id) where external_id is not null;
create index if not exists titles_status_idx        on public.titles (status);
create index if not exists titles_score_idx         on public.titles (score desc nulls last);
create index if not exists titles_year_idx          on public.titles (year);
create index if not exists titles_match_status_idx  on public.titles (match_status);
create index if not exists titles_franchise_idx     on public.titles (franchise_key);
create index if not exists titles_genres_gin        on public.titles using gin (genres);
create index if not exists titles_search_trgm       on public.titles using gin (search_text gin_trgm_ops);

create or replace function public.touch_updated_at() returns trigger
language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end $$;

drop trigger if exists titles_touch_updated_at on public.titles;
create trigger titles_touch_updated_at before update on public.titles
  for each row execute function public.touch_updated_at();

alter table public.titles enable row level security;

-- Aggregated stats in one round trip.
create or replace function public.library_stats() returns jsonb
language sql stable as $$
  select jsonb_build_object(
    'total',        (select count(*) from titles),
    'favorites',    (select count(*) from titles where favorite),
    'byStatus',     (select coalesce(jsonb_object_agg(status, c), '{}') from (select status, count(*) c from titles group by status) s),
    'byMatch',      (select coalesce(jsonb_object_agg(match_status, c), '{}') from (select match_status, count(*) c from titles group by match_status) s),
    'byKind',       (select coalesce(jsonb_object_agg(kind, c), '{}') from (select kind, count(*) c from titles group by kind) s),
    'genres',       (select coalesce(jsonb_agg(jsonb_build_object('genre', g, 'count', c) order by c desc), '[]')
                       from (select unnest(genres) g, count(*) c from titles group by 1) s),
    'watchedGenres',(select coalesce(jsonb_agg(jsonb_build_object('genre', g, 'count', c) order by c desc), '[]')
                       from (select unnest(genres) g, count(*) c from titles where status = 'watched' group by 1) s),
    'byYear',       (select coalesce(jsonb_agg(jsonb_build_object('year', year, 'count', c) order by year), '[]')
                       from (select year, count(*) c from titles where year is not null and status = 'watched' group by year) s),
    'averageScoreWatched',   (select round(avg(score)::numeric, 1) from titles where status = 'watched' and score is not null),
    'averagePersonalRating', (select round(avg(personal_rating)::numeric, 1) from titles where personal_rating is not null),
    'yearRange',    (select jsonb_build_object('min', min(year), 'max', max(year)) from titles)
  );
$$;
