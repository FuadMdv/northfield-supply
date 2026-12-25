// Guard for AI rewrites: every amount, number, date and weekday in the rewrite must already be in
// the draft. Anything new is something the model made up, so the office checks it before sending.

const MONTHS = "jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec";
const WEEKDAYS = "monday|tuesday|wednesday|thursday|friday|saturday|sunday|mon|tue|tues|wed|thu|thur|thurs|fri|sat|sun";

// "Dec 18", "$1,240", "17.1%", "3", "Tuesday"
const FACT = new RegExp(
  `\\b(?:${MONTHS})[a-z]*\\.?\\s+\\d{1,2}\\b|\\$?\\d[\\d,]*(?:\\.\\d+)?%?|\\b(?:${WEEKDAYS})\\b`,
  "gi",
);

// Same fact, same key: "$1,240" and "1240" match, "December 18" and "Dec 18" match.
function key(fact: string): string {
  const date = fact.match(new RegExp(`^(${MONTHS})[a-z]*\\.?\\s+(\\d{1,2})$`, "i"));
  if (date) return `${date[1].slice(0, 3).toLowerCase()} ${Number(date[2])}`;
  if (/^[a-z]/i.test(fact)) return fact.slice(0, 3).toLowerCase();
  return fact.replace(/[$,]/g, "");
}

const facts = (text: string) => text.match(FACT) ?? [];

/** Facts in `rewrite` that are not in `source`, as written in the rewrite. */
export function newFacts(source: string, rewrite: string): string[] {
  const known = new Set(facts(source).map(key));
  const added = facts(rewrite).filter((f) => !known.has(key(f)));
  return [...new Set(added)];
}
