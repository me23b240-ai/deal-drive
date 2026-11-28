alter table public.deal_items add column if not exists paid_in text not null default 'cash';
alter table public.deal_items add column if not exists cost_offset_category text;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'deal_items_paid_in_chk') then
    alter table public.deal_items add constraint deal_items_paid_in_chk
      check (paid_in in ('cash', 'kind_goodies', 'kind_cost_offset'));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'deal_items_cost_offset_cat_chk') then
    alter table public.deal_items add constraint deal_items_cost_offset_cat_chk
      check (cost_offset_category is null or cost_offset_category in ('hotel', 'flights', 'production', 'prizes', 'other'));
  end if;
end $$;