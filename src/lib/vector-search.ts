import { CATALOG } from "./catalog";
import { embeddings, productText, type EmbeddingsAdapter } from "./embeddings";
import type { Query } from "./postgres-store";

export async function indexCatalog(query: Query, adapter: EmbeddingsAdapter) {
  for (const p of CATALOG.filter(p => !p.discontinued)) {
    const text = productText(p);
    const vector = await adapter.embed(text);
    await query(`insert into product_embeddings(product_id,embedding,text,model) values ($1,$2::vector,$3,$4)
      on conflict(product_id) do update set embedding=excluded.embedding,text=excluded.text,model=excluded.model,updated_at=now()`,
      [p.sku, JSON.stringify(vector), text, adapter.model]);
  }
}

export async function similarities(request: string, query: Query, adapter = embeddings()) {
  const vector = await adapter.embed(request);
  const rows = await query(`select product_id, 1 - (embedding <=> $1::vector) as similarity
    from product_embeddings where model=$2 order by embedding <=> $1::vector limit 32`,
    [JSON.stringify(vector), adapter.model]);
  if (!rows.length) throw new Error("Catalog needs indexing");
  return new Map(rows.map(row => [String(row.product_id), Number(row.similarity)]));
}
