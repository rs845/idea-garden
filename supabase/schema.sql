-- Idea Garden schema. Paste this whole file into Supabase → SQL Editor → Run.
-- Safe to run more than once.

create table if not exists public.seeds (
  id            uuid primary key default gen_random_uuid(),
  title         text not null check (char_length(title) between 1 and 80),
  description   text not null default '' check (char_length(description) <= 1000),
  color         text not null default '#ff8fab',
  planter       text not null check (char_length(planter) between 1 and 40),
  planter_emoji text not null default '🌱',
  created_at    timestamptz not null default now()
);

create table if not exists public.nurtures (
  id           uuid primary key default gen_random_uuid(),
  seed_id      uuid not null references public.seeds(id) on delete cascade,
  kind         text not null check (kind in ('water', 'comment', 'experiment')),
  body         text not null default '' check (char_length(body) <= 1000),
  author       text not null check (char_length(author) between 1 and 40),
  author_emoji text not null default '🌱',
  created_at   timestamptz not null default now()
);

create index if not exists nurtures_seed_id_idx on public.nurtures(seed_id);

-- Row level security: anyone with the link can read, plant and nurture.
-- Nobody can edit or delete from the app (do that in the Supabase dashboard).
alter table public.seeds enable row level security;
alter table public.nurtures enable row level security;

drop policy if exists "anyone can read seeds" on public.seeds;
create policy "anyone can read seeds" on public.seeds for select using (true);
drop policy if exists "anyone can plant seeds" on public.seeds;
create policy "anyone can plant seeds" on public.seeds for insert with check (true);

drop policy if exists "anyone can read nurtures" on public.nurtures;
create policy "anyone can read nurtures" on public.nurtures for select using (true);
drop policy if exists "anyone can nurture" on public.nurtures;
create policy "anyone can nurture" on public.nurtures for insert with check (true);

-- Newer Supabase projects don't grant table access to the public roles by default.
grant usage on schema public to anon, authenticated;
grant select, insert on public.seeds, public.nurtures to anon, authenticated;

-- Live updates: friends see each other's watering in real time.
do $$
begin
  begin
    alter publication supabase_realtime add table public.seeds;
  exception when duplicate_object then null;
  end;
  begin
    alter publication supabase_realtime add table public.nurtures;
  exception when duplicate_object then null;
  end;
end $$;
