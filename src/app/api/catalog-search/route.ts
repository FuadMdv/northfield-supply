import { NextResponse } from "next/server";
import { z } from "zod";
import { aiError, askClaude, type AiUsage } from "@/lib/ai";
import { mayCallClaude } from "@/lib/ai-limit";
import { readBody } from "@/lib/api";
import { RECORDED_SEARCHES, SEARCH_SYSTEM, SearchSchema, searchPrompt, shortlist, toMatches, wordMatches, type Match } from "@/lib/catalog-search";
import { demoErp } from "@/lib/erp";
import { similarities } from "@/lib/vector-search";
import { database, currentUser, customerOf } from "@/lib/store";

// "Ask the catalog". Code builds the shortlist, Claude picks from it, code checks the picks.
// Without an API key, or past the daily limit, the sample requests show Claude's recorded answer and anything else gets hybrid matches.
export async function POST(req: Request) {
  const body = await readBody(req, z.object({ request: z.string().trim().min(3).max(300) }));
  if (body instanceof NextResponse) return body;
  const customer = customerOf(await currentUser());
  let indexed;
  if (process.env.DATABASE_URL) {
    try {
      indexed = await similarities(body.request, database().query);
    } catch {
      console.warn("Vector index unavailable. Using local catalog vectors.");
    }
  }
  const { list, strong, hidden, reasons } = shortlist(body.request, customer, indexed);

  const reply = (matches: Match[], mode: "ai" | "example" | "hybrid", extra: { questions?: string[]; dropped?: string[]; usage?: AiUsage } = {}) =>
    NextResponse.json({ matches: matches.map(m => ({ ...m, retrieval: reasons[m.sku] })),  hidden, mode, questions: extra.questions ?? [], dropped: extra.dropped ?? [], usage: extra.usage });

  if (list.length === 0) return reply([], "hybrid", { questions: ["Nothing in the catalog matches these words. Try the name of the item."] });

  const recorded = RECORDED_SEARCHES[body.request];
  if (!(await mayCallClaude())) {
    if (!recorded) return reply(wordMatches(strong, demoErp, body.request), "hybrid");
    const { matches, dropped } = toMatches(body.request, list, recorded, demoErp);
    return reply(matches, "example", { questions: recorded.questions, dropped });
  }

  try {
    const { data, usage } = await askClaude("catalog_search", SearchSchema, SEARCH_SYSTEM, searchPrompt(body.request, list, demoErp));
    const { matches, dropped } = toMatches(body.request, list, data, demoErp);
    return reply(matches, "ai", { questions: data.questions, dropped, usage });
  } catch (e) {
    return aiError(e);
  }
}
