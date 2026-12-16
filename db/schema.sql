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

-- ==================================================================
-- 5. TABLE PERMISSIONS: logged-in users can access these tables
--    (RLS above then limits them to their own rows)
-- ==================================================================
grant select on public.profiles to authenticated;
grant select, insert on public.puzzle_results to authenticated;

-- =================================================================
-- 6. GLOBAL STATS: daily statistics for each puzzle type and date
-- =================================================================  

create function public.daily_puzzle_stats(p_puzzle_type text, p_puzzle_date date)
returns table (
  players bigint,
  solved bigint,
  average_time numeric,
  average_guesses numeric
)
language sql
stable
security definer set search_path = ''
as $$
  select
    count(*),
    count(*) filter (where solved),
    round(avg(time_seconds), 1),
    round(avg(guesses), 1)
  from public.puzzle_results
  where puzzle_type = p_puzzle_type
    and puzzle_date = p_puzzle_date;
$$;

revoke execute on function public.daily_puzzle_stats(text, date) from public, anon;
grant execute on function public.daily_puzzle_stats(text, date) to authenticated;

-- =====================================================
-- 7. LET USERS CHANGE THEIR OWN USERNAME (settings page)
-- =====================================================
create policy "Users can update their own profile"
  on public.profiles for update
  to authenticated
  using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);

-- Only the username column can be changed, not id or created_at
grant update (username) on public.profiles to authenticated;

-- ===========================================================================
-- 8. EMAIL CHANGE PROGRESS: which confirmation links have been clicked
--    With "Secure email change", Supabase emails a link to the current AND
--    the new address. Clicking one blanks out that address's token in
--    auth.users. This tells the settings page which one is still waiting,
--    and when the links were sent (they expire after 20 minutes), without
--    ever sending the tokens themselves to the browser.
-- ===========================================================================
drop function if exists public.email_change_status();

create function public.email_change_status()
returns table (
  new_email text,
  current_confirmed boolean,
  new_confirmed boolean,
  sent_at timestamptz
)
language sql
stable
security definer set search_path = ''
as $$
  select
    u.email_change,
    u.email_change_confirm_status > 0 and coalesce(u.email_change_token_current, '') = '',
    u.email_change_confirm_status > 0 and coalesce(u.email_change_token_new, '') = '',
    u.email_change_sent_at
  from auth.users u
  where u.id = (select auth.uid())
    and coalesce(u.email_change, '') <> '';
$$;

revoke execute on function public.email_change_status() from public, anon;
grant execute on function public.email_change_status() to authenticated;

-- ===========================================================================
-- 9. CANCEL A PENDING EMAIL CHANGE ("Cancel change" on the settings page,
--    and automatically once the links expire)
--    Supabase has no built-in way to cancel, so this clears the pending
--    change for the logged-in user only. It also deletes the link tokens,
--    so the old links stop working instead of finishing the change later.
-- ===========================================================================
create function public.cancel_email_change()
returns void
language sql
security definer set search_path = ''
as $$
  delete from auth.one_time_tokens
  where user_id = (select auth.uid())
    and token_type in ('email_change_token_current', 'email_change_token_new');

  update auth.users
  set email_change = '',
      email_change_token_current = '',
      email_change_token_new = '',
      email_change_confirm_status = 0,
      email_change_sent_at = null
  where id = (select auth.uid());
$$;

revoke execute on function public.cancel_email_change() from public, anon;
grant execute on function public.cancel_email_change() to authenticated;