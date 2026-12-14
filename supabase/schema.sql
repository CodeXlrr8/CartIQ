begin;
create table if not exists public.products (
  id text primary key, store text not null, product_key text not null unique,
  title text not null, slug text not null, created_at timestamptz not null default now()
);
create table if not exists public.snapshots (
  id bigint generated always as identity primary key,
  product_id text not null references public.products(id), variant_key text not null,
  store text not null, price numeric not null, effective_price numeric not null,
  comparison_price numeric, mrp numeric, in_stock boolean, fetched_at timestamptz not null
);
create index if not exists snapshots_history on public.snapshots(product_id, fetched_at, id);
create table if not exists public.usage (month text primary key, count integer not null check(count >= 0));
create table if not exists public.cache (key text primary key, value jsonb not null, expires_at timestamptz not null);
alter table public.products enable row level security;
alter table public.snapshots enable row level security;
alter table public.usage enable row level security;
alter table public.cache enable row level security;
revoke all on public.products, public.snapshots, public.usage, public.cache from anon, authenticated;
grant select, insert, update, delete on public.products, public.snapshots, public.usage, public.cache to service_role;
grant usage on sequence public.snapshots_id_seq to service_role;

create or replace function public.reserve_search(p_month text, p_limit integer)
returns boolean language sql volatile set search_path = '' as $$
  with claimed as (
    insert into public.usage as u(month,count) select p_month,1 where p_limit > 0
    on conflict(month) do update set count=u.count+1 where u.count < p_limit returning 1
  ) select exists(select from claimed)
$$;

-- Each identifier gets a one-hour window beginning with its first lookup.
create or replace function public.limit_lookup(p_hash text)
returns bigint language plpgsql volatile set search_path = '' as $$
declare deadline timestamptz;
begin
  insert into public.cache as c(key,value,expires_at)
  values ('rate:' || p_hash, '1', now()+interval '1 hour')
  on conflict(key) do update set
    value=case when c.expires_at <= now() then '1'::jsonb else to_jsonb(c.value::int+1) end,
    expires_at=case when c.expires_at <= now() then excluded.expires_at else c.expires_at end
  where c.expires_at <= now() or c.value::int < 5
  returning expires_at into deadline;
  if found then return 0; end if;
  select expires_at into deadline from public.cache where key='rate:' || p_hash;
  return ceil(extract(epoch from deadline)*1000)::bigint;
end $$;

-- A short shared lease also coalesces identical misses on different instances.
create or replace function public.claim_lookup(p_key text)
returns boolean language sql volatile set search_path = '' as $$
  with claimed as (
    insert into public.cache as c(key,value,expires_at)
    values ('lease:' || p_key,'true',now()+interval '30 seconds')
    on conflict(key) do update set expires_at=excluded.expires_at where c.expires_at <= now()
    returning 1
  ) select exists(select from claimed)
$$;
revoke all on function public.reserve_search(text,integer), public.limit_lookup(text), public.claim_lookup(text) from public, anon, authenticated;
grant execute on function public.reserve_search(text,integer), public.limit_lookup(text), public.claim_lookup(text) to service_role;
commit;
