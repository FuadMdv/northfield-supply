import postgres from "postgres";
import { embeddings } from "../src/lib/embeddings";
import { indexCatalog } from "../src/lib/vector-search";

if (!process.env.DATABASE_URL) throw new Error("Configure DATABASE_URL before indexing.");
const sql = postgres(process.env.DATABASE_URL, { prepare: false });
try {
  await indexCatalog((text, values) => sql.unsafe(text, values as string[]), embeddings());
} finally {
  await sql.end();
}
