import { evaluateRetrieval } from "./retrieval";
// npm run eval
// With ANTHROPIC_API_KEY set, every case calls Claude and the run reports cost and latency.
// Without a key, the recorded answers are checked and the rest is skipped.

import type { AiUsage } from "../src/lib/ai";
import { demoErp } from "../src/lib/erp";
import { CART_SYSTEM, CartSchema, cartPrompt } from "../src/lib/order-text";
import { SEARCH_SYSTEM, SearchSchema, searchPrompt, shortlist } from "../src/lib/catalog-search";
import { candidates, RANK_SYSTEM, rankPrompt, RankSchema } from "../src/lib/substitutes";
import { CASES, customer, LAST_ORDER, type Check, type EvalCase } from "./cases";

const live = process.argv.includes("--live") && Boolean(process.env.ANTHROPIC_API_KEY);
type Result = { name: string; checks: Check[] | null; usage?: AiUsage; error?: string };

function offline(c: EvalCase): Check[] | null {
  if (c.kind === "rank") return c.recorded ? c.expect(c.recorded) : null;
  if (c.kind === "search") return c.recorded ? c.expect(c.recorded) : null;
  return c.recorded ? c.expect(c.recorded) : null;
}

async function runCase(c: EvalCase): Promise<Result> {
  if (!live) return { name: c.name, checks: offline(c) };
  const { askClaude } = await import("../src/lib/ai"); // loaded only for live runs
  try {
    if (c.kind === "rank") {
      const list = candidates(c.item, customer(c.customerId), demoErp);
      const { data, usage } = await askClaude("rank_substitutes", RankSchema, RANK_SYSTEM, rankPrompt(c.item, list));
      return { name: c.name, checks: c.expect(data), usage };
    }
    if (c.kind === "search") {
      const { list } = shortlist(c.request, customer(c.customerId));
      const { data, usage } = await askClaude("catalog_search", SearchSchema, SEARCH_SYSTEM, searchPrompt(c.request, list, demoErp));
      return { name: c.name, checks: c.expect(data), usage };
    }
    const { data, usage } = await askClaude("cart_from_text", CartSchema, CART_SYSTEM, cartPrompt(c.message, LAST_ORDER));
    return { name: c.name, checks: c.expect(data), usage };
  } catch (e) {
    return { name: c.name, checks: [], error: (e as Error).message };
  }
}

const results: Result[] = [];
for (const c of CASES) results.push(await runCase(c));

let failed = 0;
for (const r of results) {
  if (!r.checks) {
    console.log(`  skip  ${r.name} (needs ANTHROPIC_API_KEY)`);
    continue;
  }
  const bad = r.checks.filter((k) => !k.pass);
  if (bad.length || r.error) failed++;
  const time = r.usage ? `  ${(r.usage.ms / 1000).toFixed(1)} s, $${r.usage.costUsd.toFixed(3)}` : "";
  console.log(`  ${bad.length || r.error ? "FAIL" : "pass"}  ${r.name}${time}`);
  if (r.error) console.log(`        error: ${r.error}`);
  for (const k of bad) console.log(`        ✗ ${k.name}${k.got === undefined ? "" : `: got ${JSON.stringify(k.got)}`}`);
}

const ran = results.filter((r) => r.checks);
const calls = results.flatMap((r) => (r.usage ? [r.usage] : []));
console.log(`\n${ran.length - failed} of ${ran.length} cases passed${live ? "" : " (offline: recorded answers only)"}.`);
if (calls.length) {
  const cost = calls.reduce((s, u) => s + u.costUsd, 0);
  const average = calls.reduce((s, u) => s + u.ms, 0) / calls.length;
  console.log(`${calls.length} AI calls, $${cost.toFixed(3)} in all, ${(average / 1000).toFixed(1)} s on average.`);
}
process.exitCode = evaluateRetrieval() && !failed ? 0 : 1;
