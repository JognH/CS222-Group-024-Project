-- =============
-- 1. PROFILES
-- =============
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  username text not null unique check (username ~ '^[A-Za-z0-9_]{3,20}$'),
  created_at timestamptz not null default now()
);

-- ===================
-- 2. PUZZLE RESULTS
-- ===================
create table public.puzzle_results (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  puzzle_type text not null check (puzzle_type in ('wordle', 'sudoku', 'geography', 'maze')),
  puzzle_date date not null,
  solved boolean not null,
  time_seconds integer check (time_seconds >= 0),
  guesses integer check (guesses >= 0),
  points integer check (points >= 0),
  created_at timestamptz not null default now(),
  unique (user_id, puzzle_type, puzzle_date)
);

-- =========================================================
-- 3. AUTO-CREATE A PROFILE WHEN SOMEONE SIGNS UP
-- =========================================================
create function public.handle_new_user()
returns trigger
language plpgsql
security definer set search_path = ''
as $$
begin
  insert into public.profiles (id, username)
  values (new.id, new.raw_user_meta_data ->> 'username');
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

-- =======================
-- 4. ROW LEVEL SECURITY
-- =======================
alter table public.profiles enable row level security;
alter table public.puzzle_results enable row level security;

create policy "Users can read their own profile"
  on public.profiles for select
  to authenticated
  using ((select auth.uid()) = id);

create policy "Users can read their own results"
  on public.puzzle_results for select
  to authenticated
  using ((select auth.uid()) = user_id);

create policy "Users can add their own results"
  on public.puzzle_results for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

  -- =========================================================
-- 5. TABLE PERMISSIONS: logged-in users can access these tables
--    (RLS above then limits them to their own rows)
-- =========================================================
grant select on public.profiles to authenticated;
grant select, insert on public.puzzle_results to authenticated;