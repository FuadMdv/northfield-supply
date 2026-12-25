import { aiConfigured } from "./ai";
import { store } from "./store";

const DEFAULT_CALLS_A_DAY = 100;

/** Whether the next request may go to Claude. It counts the call, so ask only right before making it. */
export async function mayCallClaude() {
  if (!aiConfigured()) return false;
  const limit = Number(process.env.AI_CALLS_PER_DAY || DEFAULT_CALLS_A_DAY);
  return store().takeAiCall(new Date().toISOString().slice(0, 10), Number.isInteger(limit) ? limit : DEFAULT_CALLS_A_DAY);
}
