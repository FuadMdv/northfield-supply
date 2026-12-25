-- A public link lets strangers call Claude, so every call is counted and a day has a limit.

create table ai_calls (
  day   date primary key,
  calls integer not null check (calls > 0)
);

-- No policies: only the server reads and writes it.
alter table ai_calls enable row level security;
