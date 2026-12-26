-- What Northfield's own people did after an order came in: packed it, released it, delivered it,
-- took a payment, ordered from a supplier. Nothing is changed in place; the screens add the log up.

create type work_kind as enum ('packed', 'released', 'delivered', 'paid', 'purchase');

create table work_log (
  id         bigint generated always as identity primary key,
  kind       work_kind not null,
  subject    text not null,                    -- an order, an invoice or a supplier
  person_id  text not null references people (id),
  done_on    date not null,
  cases      jsonb,                            -- cases by SKU, for a packed order and a purchase
  unique (kind, subject)                       -- two people cannot do the same step twice
);

alter table work_log enable row level security;
create policy "Northfield staff see the work log" on work_log for select to authenticated using (is_staff());
