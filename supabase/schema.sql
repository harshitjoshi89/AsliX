-- Run once in the Supabase SQL Editor for YOUR project.
create table if not exists public.scans (
 id uuid primary key,
 user_id uuid not null references auth.users(id) on delete cascade default auth.uid(),
 created_at timestamptz not null default now(),
 result jsonb not null check (octet_length(result::text) <= 100000)
);
alter table public.scans enable row level security;
revoke all on public.scans from anon;
grant select,insert,delete on public.scans to authenticated;
create policy "read own scans" on public.scans for select to authenticated using ((select auth.uid())=user_id);
create policy "insert own scans" on public.scans for insert to authenticated with check ((select auth.uid())=user_id);
create policy "delete own scans" on public.scans for delete to authenticated using ((select auth.uid())=user_id);
create index if not exists scans_user_created on public.scans(user_id,created_at desc);

-- Authenticated external lookup allowance: three requests per day per user.
-- Atomic UPSERT prevents races across Vercel instances. Table is not directly accessible.
create table if not exists public.reputation_usage(user_id uuid references auth.users(id) on delete cascade,day date not null,used integer not null,primary key(user_id,day));
alter table public.reputation_usage enable row level security;
revoke all on public.reputation_usage from anon,authenticated;
create or replace function public.consume_reputation_quota() returns boolean
language plpgsql security definer set search_path = '' as $$
declare updated integer;
begin
 if auth.uid() is null then return false; end if;
 insert into public.reputation_usage(user_id,day,used) values(auth.uid(),current_date,1)
 on conflict(user_id,day) do update set used=public.reputation_usage.used+1 where public.reputation_usage.used<3
 returning used into updated;
 return updated is not null;
end;$$;
revoke all on function public.consume_reputation_quota() from public,anon;
grant execute on function public.consume_reputation_quota() to authenticated;
