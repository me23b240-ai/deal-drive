-- Reseeding deletes team members; pending AI actions must not block it.
do $$
declare r record;
begin
  for r in
    select c.conname, pg_get_constraintdef(c.oid) as def
      from pg_constraint c
     where c.contype = 'f'
       and c.conrelid = 'public.ai_actions'::regclass
       and c.confrelid = 'public.team_members'::regclass
  loop
    if r.def not ilike '%on delete%' then
      execute format('alter table public.ai_actions drop constraint %I', r.conname);
      execute format('alter table public.ai_actions add constraint %I %s on delete cascade', r.conname, r.def);
    end if;
  end loop;
end $$;
notify pgrst, 'reload schema';