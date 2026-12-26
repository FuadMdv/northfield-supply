# Northfield Supply: software for a wholesaler

It runs a food-service and janitorial wholesaler from the order to the money. Restaurants reorder online, the warehouse packs the truck, a delivery becomes an invoice, and stock is bought before it runs out.
Northfield, its customers and its people are made up. The workflow is the one wholesale buyers run every Friday.

## One order, all the way

1. A restaurant repeats its order at today's prices and stock, with a replacement for anything discontinued.
2. **Warehouse** packs it for Friday's truck. What is not on the shelf is marked with the day it comes back.
3. An order that would take a customer over the credit limit waits. A payment lifts the hold, or the owner releases it.
4. A delivery becomes an invoice, for the cases that were on the truck.
5. **Payments** shows who is late, with a reminder ready to copy.
6. **Purchasing** counts the days each item will last and prepares the order to each supplier. The owner approves it.

## The reorder

Most portals copy the old cart as it was when you press "Repeat last order". This one rebuilds the order against today:

- **Prices:** today's contract price for every line, with each change spelled out ("Up $2 a case").
- **Stock:** what ships now and what follows, with the restock date ("7 ship now, 5 back Jan 6").
- **Discontinued items:** the closest replacements, ranked, with a plain reason for each, and the price per unit compared with the old item.
- **Before sending:** the buyer sees the whole difference ("$1,476 last time, $1,525 today: 3 prices up, 1 down, 1 item replaced") and whether the order needs an approver.

## Screens

![Overview: Friday's order, what it costs next to past weeks, and what still needs an answer](shots/overview-1440.png)

| Screen | Who | What it does |
|---|---|---|
| Home | Northfield rep and owner | Orders by week with the coming weeks from each customer's rhythm, who is due or late, and the customer to win back first with a message to copy. |
| Customers | Northfield rep and owner | Every account by its rhythm: who is due, late or has stopped, and the margin. “What ran short” lists the cases that did not come and the replacements buyers refused. |
| One customer | Northfield rep and owner | Its orders over time, the margin on every line of the one picked, what the next order will probably hold (pick the Next column), and a message to copy. |
| Warehouse | Northfield rep and owner | The orders for Friday's truck. Pack an order case by case, then mark it as delivered. |
| Purchasing | Northfield rep and owner | What runs out first, and today's order to each supplier. Only the owner approves it. |
| Payments | Northfield rep and owner | Who owes what and how late it is. Mark an invoice as paid or write a reminder. |
| Overview | everyone | What Friday's order costs next to past weeks, what is in it, and the one thing to settle first. Pick a week to see what was in it, or an item to see its price and change its cases. |
| Friday order | buyer, approver | The last order rebuilt line by line. Accept the replacement ranked first or compare the others, change quantities, paste a text order, then send. |
| Catalog | everyone | Contract prices and stock. Ask for items in your own words ("food-safe gloves, no latex, about 2,000"). |
| Deliveries | everyone | History and packing slips. An approver approves or declines orders over a buyer's limit. |
| Account | everyone | Credit, order rules, people and what each role may do. |

A visitor starts as the owner. Switch between the four demo people from the bottom of the menu:

- Maya Bennett is a buyer with a $1,500 limit.
- Daniel Okafor is the approver.
- Priya Shah is the Northfield rep.
- Helen Brandt owns Northfield. Sees every account, approves orders to suppliers and sets the lowest margin an order may have.

## Who to call today

The Customers screen uses arithmetic, not AI (`src/lib/accounts.ts`). A customer's rhythm is the median gap between its orders, so one long holiday gap does not change it.
The next order is due one gap after the last. More than two days past that is late. A customer has stopped buying after two missed orders in a row, and only once the silence is twice as long as their own longer gaps, so an uneven buyer is not written off early.
Sales and cost come from a demo ledger that stands in for the ERP's (`src/lib/sales.ts`), counted up to a fixed date.

## Forecast, margins and lost customers

Three endpoints for the rep and the owner. All of it is arithmetic, no AI. The staff home shows them.

- **Reorder forecast** (`GET /api/forecast`, `src/lib/forecast.ts`). For each item a customer buys, the next date and cases are the median gap and median quantity of their last 12 purchases. The range is the middle half of that history, with at least a day either side. The purchases behind it come with it. When a buyer has switched from a discontinued item to its replacement, the history carries over. Fewer than three order days gives "not enough orders", and an item they dropped gives "stopped". A restaurant can load its own forecast.
- **Margin control** (`GET /api/margins`, `src/lib/margins.ts`). Price, cost, discount from list and margin for every line and order, before freight, which the ledger does not have. An order below the floor names the line that caused it and the price, to the cent, that repairs the order. If that price would be above list, it says so. The owner sets the floor with `PATCH /api/margins/floor`.
- **Customers who stopped buying** (`GET /api/lapsed`, `src/lib/accounts.ts`). Last order, usual gap, days late and yearly sales at risk: the average order times the orders in a year at their usual rhythm. A year projected from a few weeks is rough, so the reply says how much history it used.

Costs never leave Northfield. Margin endpoints refuse a restaurant, the cost list is not in the browser bundle, and no database table has a cost, because buyers can read their own order lines. `tests/routes.test.ts` checks this by calling the real routes as each person.

## Warehouse, purchasing and payments

All of it is arithmetic, no AI. Every step after an order (packed, released, delivered, paid, bought) is one entry in a work log that never changes (`src/lib/work.ts`), and the three screens are worked out from it. The log takes each step once, so two people cannot pack the same order.

- **Warehouse** (`src/lib/warehouse.ts`). The server checks each step against the order as it is now: no more cases than the shelf has, no packing while the order is on hold, no delivery before packing.
- **Purchasing** (`src/lib/purchasing.ts`). Cases sold in the last eight weeks give the pace, without customers who stopped buying. A replacement takes over the sales of the discontinued item. An item is ordered when it cannot last until a week after the supplier's delivery, in full pallet layers, for four weeks of sales.
- **Payments** (`src/lib/receivables.ts`). An invoice is due 14 days after the delivery. The credit check uses what the customer owes at that moment.

Nothing leaves the app: an approved order to a supplier and a reminder are there to copy, and "Paid" records a payment made elsewhere.

## How the AI is kept honest

AI only drafts. Code decides prices and rules, and a person presses the button.

- **AI picks, code decides.** For a discontinued item, code first narrows the catalog to real candidates: same kind and size, a pack within 25%, and nothing the customer has blocked (`candidates()` in `src/lib/substitutes.ts`). Claude only ranks that list and writes one reason for each.
- **Nothing invented.** A SKU that was not a candidate is dropped. A reason that brings in a number, date or weekday not found in the candidate line is replaced with one built from the product facts (`toOffers()`, using `src/lib/grounding.ts`).
- **Ask the catalog.** Code combines weighted keyword matches and cosine similarity, keeps eight candidates and removes account restrictions and explicit exclusions before Claude sees the list. Code rejects unlisted SKUs, checks claims and rounds requested units up to whole cases. Local search uses a small task vocabulary and hashed terms for repeatable matching; optional pgvector retrieval uses the selected encoder. See `src/lib/catalog-search.ts`, `src/lib/embeddings.ts`, and `src/lib/vector-search.ts`.
- **Text orders.** A pasted message ("same as last week but 2 more cases of gloves, no bleach") becomes SKUs and case counts only (`src/lib/order-text.ts`). Unknown SKUs are dropped. Unclear items come back as questions. Prices then come from the ERP like for any other order.
- **The server decides.** When an order is sent, the server rebuilds it from the draft. It then checks the buyer's limit, the credit limit and the role, and only after that writes the order (`checkSend()` in `src/lib/reorder.ts`, `src/app/api/orders/route.ts`). The browser cannot set a price.
- **A person confirms.** AI never places an order, sends a message or changes a price. Every action waits for a button press.
- **Cost and latency.** Each Claude call logs one JSON line (`event: "ai_call"`) with its task, time, tokens and cost (`src/lib/ai.ts`). The interface makes those figures available with the result.
- **No key required.** Sample requests are marked as recorded results. Other catalog queries use local hybrid matching instead of Claude (`src/app/api/catalog-search/route.ts`).

## Engineering

- **Integrations:** prices and stock come only through the `Erp` interface (`src/lib/erp.ts`). The demo uses an in-memory version, and a real connector can replace it without touching the screens.
- **Database:** the routes talk to one `OrderStore` interface (`src/lib/order-store.ts`). Without `DATABASE_URL`, orders live in server memory. With it, the same calls run SQL on Postgres (`src/lib/postgres-store.ts`). An order, its lines and the buyer's answers to replacement offers are saved in one transaction. An approval is a single conditional update, so two approvers cannot both act on one order. The tables are in `supabase/migrations`, and `npm run seed-sql` writes `supabase/seed.sql` from the same demo data the memory store uses.
- **Row-level security:** buyers and approvers see only their own restaurant, reps see the customers they manage and how those customers answered replacement offers, and the owner sees every account. Only Northfield staff can read the margin floor. There are no write policies, so nothing is written from the browser: the server writes after its checks. Prices stay in the ERP, and the database keeps the price paid on each line.
- **Validation:** API routes that accept JSON validate the body through a zod schema (`src/lib/api.ts`). Bad input gets a plain 400, and a missing role gets a 403.
- **Tests:** run `npm test`. They cover the reorder maths, the reorder forecast, margins and lapsed customers, the role checks on the routes, the approval and credit rules, the replacement filters, the catalog search, and the guards against invented SKUs and facts. `tests/database.test.ts` runs the real migration and seed on PGlite, an in-process Postgres. It applies all five migrations and checks pgvector retrieval, matching behavior across stores, rollback of a bad line, and row-level security for a buyer, a buyer at another restaurant, the rep and a signed-out visitor.
- **Evals.** Run `npm run eval` for recorded answers, retrieval recall@8 on four paraphrases, a no-match case and a blocked-item injection. Live Claude checks require an API key and `npm run eval -- --live`.

## Run it

```bash
npm ci
npm run dev -- --hostname 127.0.0.1 --port 3203
```

Open http://127.0.0.1:3203/. Leave all settings in `.env.example` empty for the local demo. Orders live in server memory and reset on restart. Catalog supports a direct name or SKU lookup while typing, and search by need on Enter.

On Postgres:

1. Create a Supabase project.
2. Apply the six files in `supabase/migrations` in order. For a disposable demo database only, apply `supabase/seed.sql`.
3. Supply `DATABASE_URL` securely, then run `npm run index-catalog` using the same encoder as the server. The script reads shell variables, not Next.js’s `.env.local`. Repeat after catalog or encoder changes. The app falls back to local vectors if the index is unavailable.
4. For a learned encoder, configure `EMBEDDINGS_URL` (OpenAI-compatible, 384 values), `EMBEDDINGS_MODEL` and optionally `EMBEDDINGS_KEY` on both the indexer and server. A configured external encoder receives catalog text during indexing and buyer queries at runtime.
5. For local Next.js with Postgres, set `DATABASE_URL` in `.env.local` to the transaction pooler connection string.

## Deploy

The public demo runs on Vercel with its own seeded Supabase database. Nobody signs in: a visitor switches between the four made-up people.

1. Create the database as described above. Orders must live there, because Vercel runs several servers and memory is not shared between them.
2. In Vercel set `DATABASE_URL` and, for live answers, `ANTHROPIC_API_KEY`.
3. All visitors together get `AI_CALLS_PER_DAY` calls to Claude (100 by default, `src/lib/ai-limit.ts`). After that the screens show saved answers and local matches.
4. The first visit after 8:00 UTC puts the first orders back (`dailyStore` in `src/lib/postgres-store.ts`). The demo always stays on December 18, 2026, the day its ledger ends.

**Do not connect real customer data to the demo identity switch.** Server rules check the selected demo role, but the switch is not authentication. Before a production rollout, replace it with Supabase Auth, map verified users through `people.auth_user_id`, and verify database access for each role. The local database tests do not establish that a deployed environment is configured correctly.

## Stack

Next.js 16 (App Router), TypeScript, zod, Claude (`claude-opus-5-5`, structured outputs), Postgres with RLS (Supabase) through `postgres`, and PGlite for the database tests.
