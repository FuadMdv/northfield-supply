import { z } from "zod";
import type { Product } from "./types";

export interface EmbeddingsAdapter {
  model: string;
  embed(text: string): Promise<number[]>;
}

export function productText(p: Product) {
  // Unknown material and allergen information must stay unknown.
  return [p.name, p.kind, p.size, p.category, `${p.packUnits} ${p.unit} per case`, ...p.facts].filter(Boolean).join(" | ");
}

// Shared dimensions for the tasks buyers describe and the supplies that serve them.
const concepts = [
  [/\b(?:stainless|steel|inox)\b/i, "stainless steel"],
  [/\b(?:gloves?|hand protection|protect hands|protect my hands)\b/i, "hand protection"],
  [/\b(?:film wrap|cling|cover leftovers|seal bowls|cover bowls)\b/i, "food wrap"],
  [/\b(?:trash|waste|rubbish|garbage|liners?|sacks?)\b/i, "waste disposal"],
  [/\b(?:dish detergent|wash dishes|degrease pans|dishwashing)\b/i, "dishwashing"],
  [/\b(?:napkins?|serviettes?|wipe mouths)\b/i, "table napkins"],
  [/\b(?:roll towels|dry hands|drying hands|paper towels?)\b/i, "hand drying"],
  [/\b(?:sanitiz\w*|disinfect\w*|kill germs)\b/i, "sanitizing"],
  [/\b(?:nitrile|vinyl|no latex|latex[- ]free|without latex)\b/i, "latex alternatives"],
] as const;

export function sharedConcept(request: string, p: Product) {
  return concepts.find(([pattern]) => pattern.test(request) && pattern.test(productText(p)))?.[1];
}

export function demoVector(text: string) {
  const vector = Array<number>(384).fill(0);
  concepts.forEach(([pattern], i) => { if (pattern.test(text)) vector[i] = 4; });
  for (const word of new Set(text.toLowerCase().match(/[a-z]{3,}/g))) {
    let hash = 0;
    for (const char of word) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
    vector[32 + hash % 352] += 0.35;
  }
  const norm = Math.hypot(...vector) || 1;
  return vector.map(value => value / norm);
}

export const demoEmbeddings: EmbeddingsAdapter = { model: "northfield-demo-v1", embed: async text => demoVector(text) };

// Optional local or hosted sentence encoder with an OpenAI-compatible endpoint.
export function embeddings(): EmbeddingsAdapter {
  const url = process.env.EMBEDDINGS_URL;
  if (!url) return demoEmbeddings;
  const model = z.string().min(1).parse(process.env.EMBEDDINGS_MODEL);
  return { model, async embed(input) {
    const key = process.env.EMBEDDINGS_KEY;
    const res = await fetch(url, {
      method: "POST", signal: AbortSignal.timeout(8000),
      headers: { "Content-Type":"application/json", ...(key ? { Authorization: `Bearer ${key}` } : {}) },
      body: JSON.stringify({ input, model }),
    });
    if (!res.ok) throw new Error("Encoder unavailable");
    const result = z.object({data:z.array(z.object({embedding:z.array(z.number()).length(384)})).length(1)}).parse(await res.json());
    const values = result.data[0].embedding;
    const norm = Math.hypot(...values);
    if (!norm) throw new Error("Empty embedding");
    return values.map(value => value / norm);
  }};
}
