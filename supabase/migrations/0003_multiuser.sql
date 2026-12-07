-- Multi-user: shared catalog (media) + per-user lists (entries) + per-user imports.
-- Run once in Supabase → SQL Editor, after 0001 and 0002.
-- The old `titles` table is kept untouched: the owner can bring it into their
-- account from the Import page ("Traer mi biblioteca anterior").

-- Profiles (1:1 with auth.users) ------------------------------------------
create table if not exists public.profiles (
  id            uuid primary key references auth.users(id) on delete cascade,
  username      text not null unique check (username ~ '^[a-z0-9_]{3,30}$'),
  display_name  text,
  is_public     boolean not null default true,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

-- Shared catalog: one row per AniList/TMDB title, filled once for everybody --
create table if not exists public.media (
  id                   uuid primary key default gen_random_uuid(),
  source               text not null,
  external_id          text not null,
  tmdb_media_type      text,
  kind                 media_kind not null default 'unknown',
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
  popularity           int,
  cover_url            text,
  cover_color          text,
  banner_url           text,
  site_url             text,
  related_external_ids text[] not null default '{}',
  franchise_key        text,
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now(),
  unique (source, external_id)
);
create index if not exists media_franchise_idx on public.media (franchise_key);

-- Per-user list entries ---------------------------------------------------
create table if not exists public.entries (
  id               uuid primary key default gen_random_uuid(),
  user_id          uuid not null references public.profiles(id) on delete cascade,
  media_id         uuid references public.media(id) on delete set null,
  status           title_status not null default 'pending',
  label            text not null,
  title_override   text,
  search_text      text not null default '',
  raw_input        text,
  import_key       text,
  search_queries   text[] not null default '{}',
  format_hint      text,
  year_hint        int,
  match_status     match_status not null default 'unprocessed',
  match_confidence numeric(4,3),
  match_candidates jsonb not null default '[]'::jsonb,
  merged_inputs    jsonb not null default '[]'::jsonb,
  legacy_rating    numeric(3,1),
  legacy_votes     int,
  personal_rating  smallint check (personal_rating between 1 and 10),
  favorite         boolean not null default false,
  notes            text,
  progress         int,
  finished_at      timestamptz,
  sort_order       int,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);
create unique index if not exists entries_user_media_uidx on public.entries (user_id, media_id) where media_id is not null;
-- Not partial (NULLs are distinct) so it can back ON CONFLICT (user_id, import_key).
create unique index if not exists entries_user_import_uidx on public.entries (user_id, import_key);
create index if not exists entries_user_status_idx on public.entries (user_id, status);
create index if not exists entries_user_match_idx on public.entries (user_id, match_status);

-- Imports: every original line is kept so "Verificar mi lista" can audit it --
create table if not exists public.imports (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references public.profiles(id) on delete cascade,
  label       text not null,
  line_count  int not null default 0,
  created_at  timestamptz not null default now()
);
create table if not exists public.import_lines (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references public.profiles(id) on delete cascade,
  import_id   uuid references public.imports(id) on delete cascade,
  list        title_status not null,
  raw_input   text not null,
  import_key  text not null,
  payload     jsonb not null default '{}'::jsonb,
  sort_order  int,
  created_at  timestamptz not null default now(),
  unique (user_id, import_key)
);

-- updated_at triggers (function from 0001)
drop trigger if exists profiles_touch on public.profiles;
create trigger profiles_touch before update on public.profiles for each row execute function public.touch_updated_at();
drop trigger if exists media_touch on public.media;
create trigger media_touch before update on public.media for each row execute function public.touch_updated_at();
drop trigger if exists entries_touch on public.entries;
create trigger entries_touch before update on public.entries for each row execute function public.touch_updated_at();

-- Only the server (service role) talks to these tables.
alter table public.profiles     enable row level security;
alter table public.media        enable row level security;
alter table public.entries      enable row level security;
alter table public.imports      enable row level security;
alter table public.import_lines enable row level security;

-- Flattened entry + media, so lists can filter/sort on catalog fields ---------
create or replace view public.library_items with (security_invoker = true) as
select
  e.id,
  e.user_id,
  e.media_id,
  e.status,
  coalesce(m.kind, 'unknown'::media_kind)                 as kind,
  m.format,
  coalesce(e.title_override, m.title_display, e.label)     as title_display,
  case when e.title_override is null then m.title_secondary else m.title_display end as title_secondary,
  m.title_romaji, m.title_english, m.title_native, m.title_spanish,
  m.synopsis,
  coalesce(m.genres, '{}')                                 as genres,
  m.year, m.season, m.episodes, m.duration,
  coalesce(m.studios, '{}')                                as studios,
  coalesce(m.score, e.legacy_rating * 20)                  as score,
  case when m.score is not null then m.source
       when e.legacy_rating is not null then 'legacy' end  as score_source,
  m.popularity, m.cover_url, m.cover_color, m.banner_url,
  m.source, m.external_id, m.tmdb_media_type, m.site_url,
  coalesce(m.related_external_ids, '{}')                   as related_external_ids,
  m.franchise_key,
  e.label, e.title_override,
  e.match_status, e.match_confidence, e.match_candidates, e.merged_inputs,
  e.search_queries, e.format_hint, e.year_hint,
  e.raw_input, e.import_key,
  e.legacy_rating, e.legacy_votes,
  e.personal_rating, e.favorite, e.notes, e.progress, e.finished_at, e.sort_order,
  e.search_text || ' ' || coalesce(m.search_text, '')      as search_text,
  e.created_at, e.updated_at
from public.entries e
left join public.media m on m.id = e.media_id;

-- Per-user stats in one round trip.
create or replace function public.user_library_stats(p_user uuid) returns jsonb
language sql stable as $$
  with t as (select * from public.library_items where user_id = p_user)
  select jsonb_build_object(
    'total',        (select count(*) from t),
    'favorites',    (select count(*) from t where favorite),
    'byStatus',     (select coalesce(jsonb_object_agg(status, c), '{}') from (select status, count(*) c from t group by status) s),
    'byMatch',      (select coalesce(jsonb_object_agg(match_status, c), '{}') from (select match_status, count(*) c from t group by match_status) s),
    'byKind',       (select coalesce(jsonb_object_agg(kind, c), '{}') from (select kind, count(*) c from t group by kind) s),
    'genres',       (select coalesce(jsonb_agg(jsonb_build_object('genre', g, 'count', c) order by c desc), '[]')
                       from (select unnest(genres) g, count(*) c from t group by 1) s),
    'watchedGenres',(select coalesce(jsonb_agg(jsonb_build_object('genre', g, 'count', c) order by c desc), '[]')
                       from (select unnest(genres) g, count(*) c from t where status = 'watched' group by 1) s),
    'byYear',       (select coalesce(jsonb_agg(jsonb_build_object('year', year, 'count', c) order by year), '[]')
                       from (select year, count(*) c from t where year is not null and status = 'watched' group by year) s),
    'averageScoreWatched',   (select round(avg(score)::numeric, 1) from t where status = 'watched' and score is not null),
    'averagePersonalRating', (select round(avg(personal_rating)::numeric, 1) from t where personal_rating is not null),
    'yearRange',    (select jsonb_build_object('min', min(year), 'max', max(year)) from t)
  );
$$;
