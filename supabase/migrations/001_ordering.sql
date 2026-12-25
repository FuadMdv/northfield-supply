-- Northfield ordering portal: the model in src/lib/types.ts as Postgres tables.
--
-- Prices and stock are not here: they live in the ERP (src/lib/erp.ts). The database keeps what
-- the portal itself owns: accounts, people, orders with the price paid per line, and buyers'
-- answers to replacement offers.
--
-- Who may see what is enforced here, by row-level security:
--   * buyers and approvers see only their own restaurant's orders and people;
--   * Northfield reps see the customers they manage, and how those customers answered offers;
--   * nobody writes from the browser. The server rebuilds every order from today's prices,
--     checks limits and roles, then writes as the database owner.

create type person_role as enum ('buyer', 'approver', 'rep');
create type order_status as enum ('waiting', 'sent', 'delivered', 'declined');

create table people (
  id           text primary key,
  name         text not null,
  title        text not null,
  role         person_role not null,
  auth_user_id uuid unique references auth.users (id)   -- set when the person signs in with Supabase Auth
);

create table customers (
  id            text primary key,
  name          text not null,
  address       text not null,                         -- street and district only
  credit_limit  numeric(10, 2) not null check (credit_limit >= 0),
  open_invoices numeric(10, 2) not null default 0 check (open_invoices >= 0),
  rep_id        text not null references people (id),
  blocked_facts text[] not null default '{}'           -- e.g. {latex}: never offered as a replacement
);

-- Buyers and approvers belong to a restaurant. A buyer's order limit is the most they send without an approver.
create table members (
  person_id   text not null references people (id),
  customer_id text not null references customers (id),
  order_limit numeric(10, 2) check (order_limit is null or order_limit > 0),
  primary key (person_id, customer_id)
);

create table products (
  sku          text primary key,
  name         text not null,
  category     text not null,
  kind         text not null,                          -- products of one kind can replace each other
  size         text,
  pack_units   integer not null check (pack_units > 0),
  unit         text not null,
  facts        text[] not null default '{}',
  discontinued boolean not null default false
);

create sequence order_number start 10561;

create table orders (
  id          text primary key default 'NF-' || nextval('order_number'),
  customer_id text not null references customers (id),
  placed_by   text not null references people (id),
  placed_on   date not null default current_date,
  status      order_status not null,
  total       numeric(10, 2) not null check (total >= 0),
  approved_by text references people (id)
);
create index orders_customer_placed on orders (customer_id, placed_on desc);

create table order_lines (
  order_id   text not null references orders (id) on delete cascade,
  position   smallint not null,                        -- the order the buyer sees the lines in
  sku        text not null references products (sku),
  qty        integer not null check (qty > 0),
  case_price numeric(10, 2) not null check (case_price >= 0),  -- the price paid, kept for the next reorder
  primary key (order_id, sku)
);

create table replacement_decisions (
  id               bigint generated always as identity primary key,
  customer_id      text not null references customers (id),
  discontinued_sku text not null references products (sku),
  offered_sku      text not null references products (sku),
  accepted         boolean not null,
  decided_on       date not null default current_date
);
create index decisions_offered on replacement_decisions (discontinued_sku, offered_sku);

-- Access helpers. security definer so the policies can read members without recursing into its own policy.
create function is_member(c text) returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from members m join people p on p.id = m.person_id where p.auth_user_id = auth.uid() and m.customer_id = c)
$$;
create function is_rep_of(c text) returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from customers k join people p on p.id = k.rep_id where k.id = c and p.auth_user_id = auth.uid())
$$;

alter table people enable row level security;
alter table customers enable row level security;
alter table members enable row level security;
alter table products enable row level security;
alter table orders enable row level security;
alter table order_lines enable row level security;
alter table replacement_decisions enable row level security;

create policy "catalog is open to signed-in users" on products for select to authenticated using (true);

create policy "own account or managed account" on customers for select to authenticated
  using (is_member(id) or is_rep_of(id));
create policy "memberships of visible accounts" on members for select to authenticated
  using (is_member(customer_id) or is_rep_of(customer_id));
create policy "yourself and people on visible accounts" on people for select to authenticated
  using (auth_user_id = auth.uid()
    or exists (select 1 from members m where m.person_id = people.id and (is_member(m.customer_id) or is_rep_of(m.customer_id))));
create policy "orders of visible accounts" on orders for select to authenticated
  using (is_member(customer_id) or is_rep_of(customer_id));
create policy "lines of visible orders" on order_lines for select to authenticated
  using (exists (select 1 from orders o where o.id = order_id and (is_member(o.customer_id) or is_rep_of(o.customer_id))));
create policy "reps see decisions for their customers" on replacement_decisions for select to authenticated
  using (is_rep_of(customer_id));

-- No insert, update or delete policies: writes go through the server, after it has rebuilt the
-- order and checked the buyer's limit and the approver's role.
