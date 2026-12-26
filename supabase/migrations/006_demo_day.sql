-- Northfield: the day the public demo last started over
-- The first visit of a new day puts the first orders back, so what one visitor changed is gone for the next.

create table demo_day (
  only_row boolean primary key default true check (only_row),
  day      date not null
);
insert into demo_day (day) values ('2026-01-01');

-- No policies: only the server reads and writes it.
alter table demo_day enable row level security;
