-- 1. Lock and cooldown for the demo reset
create table if not exists public.demo_reset_lock (
  id text primary key,
  locked_until timestamptz not null default 'epoch'::timestamptz,
  finished_at timestamptz not null default 'epoch'::timestamptz,
  started_at timestamptz
);
alter table public.demo_reset_lock enable row level security;

create or replace function public.acquire_reset_lock(p_hold int default 180, p_cooldown int default 60)
returns text language plpgsql as $f$
declare r public.demo_reset_lock%rowtype;
begin
  insert into public.demo_reset_lock(id) values ('saarang-2027') on conflict (id) do nothing;
  select * into r from public.demo_reset_lock where id = 'saarang-2027' for update;
  if r.locked_until > now() then return 'busy'; end if;
  if r.finished_at > now() - make_interval(secs => p_cooldown) then return 'cooldown'; end if;
  update public.demo_reset_lock
     set locked_until = now() + make_interval(secs => p_hold), started_at = now()
   where id = 'saarang-2027';
  return 'ok';
end $f$;

create or replace function public.reset_lock_held() returns boolean language sql stable as $f$
  select coalesce((select locked_until > now() from public.demo_reset_lock where id = 'saarang-2027'), false);
$f$;

create or replace function public.release_reset_lock(p_ok boolean) returns void language plpgsql as $f$
begin
  update public.demo_reset_lock
     set locked_until = 'epoch'::timestamptz,
         finished_at = case when p_ok then now() else finished_at end
   where id = 'saarang-2027';
end $f$;

-- 2. Only the tables added by other sessions: no-action foreign keys stop blocking a wipe.
--    Nullable column -> set null. Required column -> cascade. Core tables are not touched.
do $$
declare r record; is_nn boolean;
begin
  for r in
    select c.conname, c.conrelid as relid, c.conkey, pg_get_constraintdef(c.oid) as def
      from pg_constraint c
      join pg_class ch on ch.oid = c.conrelid
     where c.contype = 'f'
       and c.confdeltype in ('a', 'r')
       and c.connamespace = 'public'::regnamespace
       and ch.relname in ('intros', 'creators', 'ai_actions', 'deal_checklist_items', 'peer_sponsors')
  loop
    select coalesce(bool_or(a.attnotnull), false) into is_nn
      from pg_attribute a where a.attrelid = r.relid and a.attnum = any (r.conkey);
    begin
      execute format('alter table %s drop constraint %I', r.relid::regclass, r.conname);
      execute format('alter table %s add constraint %I %s %s', r.relid::regclass, r.conname, r.def,
                     case when is_nn then 'on delete cascade' else 'on delete set null' end);
    exception when others then
      raise notice 'skipped %: %', r.conname, sqlerrm;
    end;
  end loop;
end $$;

notify pgrst, 'reload schema';