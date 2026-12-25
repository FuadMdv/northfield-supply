create extension if not exists vector;
create table product_embeddings (
  product_id text primary key references products(sku) on delete cascade,
  embedding vector(384) not null,
  text text not null,
  model text not null,
  updated_at timestamptz not null default now()
);
create index product_embeddings_cosine on product_embeddings using hnsw (embedding vector_cosine_ops);
alter table product_embeddings enable row level security;
create policy "signed-in catalog readers" on product_embeddings for select to authenticated using (true);
grant select on product_embeddings to authenticated;
