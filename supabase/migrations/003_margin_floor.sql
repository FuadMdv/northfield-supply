-- The lowest margin an order may have, and the Northfield owner who sets it.
--
-- Costs are not here on purpose: buyers can read their own order_lines, so a cost column there
-- would show them Northfield's margin. Costs stay in the ERP (src/lib/costs.ts).

alter type person_role add value 'owner';

create table margin_rule (
  only_row boolean primary key default true check (only_row),   -- one floor for the whole company
  floor    numeric(5, 4) not null check (floor between 0 and 0.9),
  set_by   text references people (id),
  set_at   timestamptz not null default now()
);
insert into margin_rule (floor) values (0.15);

-- Roles are compared as text because a new enum value cannot be used in the transaction that adds it.
create function is_owner() returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from people where auth_user_id = auth.uid() and role::text = 'owner')
$$;
create function is_staff() returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from people where auth_user_id = auth.uid() and role::text in ('rep', 'owner'))
$$;

alter table margin_rule enable row level security;
create policy "Northfield staff see the margin floor" on margin_rule for select to authenticated using (is_staff());

create policy "the owner sees every account" on customers for select to authenticated using (is_owner());
create policy "the owner sees every order" on orders for select to authenticated using (is_owner());
create policy "the owner sees every order line" on order_lines for select to authenticated using (is_owner());

-- As with orders, there are no write policies: the server checks the role, then sets the floor.
