import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { before, test } from "node:test";
import { PGlite, type Transaction } from "@electric-sql/pglite";
import { memoryStore, type NewOrder } from "../src/lib/order-store";
import { dailyStore, postgresStore, type Db, type Query } from "../src/lib/postgres-store";
import { DECISIONS, ORDERS } from "../src/lib/seed";
import type { WorkEntry } from "../src/lib/work";
import { seedSql } from "../scripts/seed-sql";

// The migration and the seed on a real Postgres (PGlite runs it in-process), checked two ways:
// the Postgres store gives the same answers as the in-memory one, and row-level security lets
// each person see only what they should.

const read = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8");
import { vector } from "@electric-sql/pglite-pgvector";
import { indexCatalog, similarities } from "../src/lib/vector-search";
import { demoEmbeddings } from "../src/lib/embeddings";
const pg = new PGlite({ extensions: { vector } });
const wrap = (client: PGlite | Transaction): Query => async (text, params) => (await client.query<Record<string, unknown>>(text, params)).rows;
const db: Db = { query: wrap(pg), transaction: (work) => pg.transaction((tx) => work(wrap(tx))) };
const store = postgresStore(db);

const UUID = { maya: "00000000-0000-4000-8000-000000000001", priya: "00000000-0000-4000-8000-000000000003", harborBuyer: "00000000-0000-4000-8000-000000000004", helen: "00000000-0000-4000-8000-000000000005" };

before(async () => {
  await pg.exec(read("./supabase-stub.sql"));
  await pg.exec(read("../supabase/migrations/001_ordering.sql"));
  await pg.exec(read("../supabase/migrations/002_product_embeddings.sql"));
  await pg.exec(read("../supabase/migrations/003_margin_floor.sql"));
  await pg.exec(read("../supabase/migrations/004_public_demo.sql"));
  await pg.exec(read("../supabase/migrations/005_work_log.sql"));
  await pg.exec(read("../supabase/migrations/006_demo_day.sql"));
  await pg.exec(seedSql());
  await indexCatalog(db.query, demoEmbeddings);
  const ranked = await similarities("cover leftovers", db.query, demoEmbeddings);
  assert.equal([...ranked.keys()][0], "FS-WRAP18");
  // Link two demo people to sign-ins, and add a buyer at another restaurant with one order.
  await pg.exec(`
    insert into auth.users (id) values ('${UUID.maya}'), ('${UUID.priya}'), ('${UUID.harborBuyer}'), ('${UUID.helen}');
    update people set auth_user_id = '${UUID.maya}' where id = 'maya';
    update people set auth_user_id = '${UUID.priya}' where id = 'priya';
    update people set auth_user_id = '${UUID.helen}' where id = 'helen';
    insert into people (id, name, title, role, auth_user_id) values ('sam', 'Sam Ito', 'Chef, Harbor Lane Café', 'buyer', '${UUID.harborBuyer}');
    insert into members (person_id, customer_id) values ('sam', 'harbor');
    insert into orders (id, customer_id, placed_by, placed_on, status, total) values ('NF-20001', 'harbor', 'sam', '2026-12-12', 'sent', 90);
    insert into order_lines (order_id, position, sku, qty, case_price) values ('NF-20001', 0, 'GL-NIT-M', 3, 30);
  `);
});

/** Runs a query as a signed-in user, the way Supabase runs queries from the browser. */
async function asUser(uuid: string, text: string) {
  return pg.transaction(async (tx) => {
    await tx.exec(`set local role authenticated; select set_config('request.jwt.claim.sub', '${uuid}', true);`);
    return (await tx.query<Record<string, unknown>>(text)).rows;
  });
}

test("the Postgres store reads the seed exactly as the memory store does", async () => {
  assert.deepEqual(await store.orders("bellwood"), await memoryStore().orders("bellwood"));
  assert.equal((await store.orders("bellwood")).length, ORDERS.length);
  assert.deepEqual(new Set((await store.decisions()).map((d) => JSON.stringify(d))), new Set(DECISIONS.map((d) => JSON.stringify(d))));
});

test("an order and its answers are saved together, with the next order number", async () => {
  const order: NewOrder = {
    customerId: "bellwood", placedBy: "maya", placedOn: "2026-12-18", status: "waiting", total: 1525,
    lines: [{ sku: "PC-2OZ-S2", qty: 6, casePrice: 45 }, { sku: "GL-NIT-M", qty: 10, casePrice: 32 }],
  };
  const answer = { customerId: "bellwood", discontinuedSku: "PC-2OZ", offeredSku: "PC-2OZ-S2", accepted: true, on: "2026-12-18" };
  const saved = await store.addOrder(order, [answer]);
  assert.equal(saved.id, "NF-10561");
  assert.deepEqual((await store.orders("bellwood"))[0], saved);
  assert.ok((await store.decisions()).some((d) => JSON.stringify(d) === JSON.stringify(answer)));
});

test("a broken line rolls the whole order back", async () => {
  const before = (await store.orders("bellwood")).length;
  const bad: NewOrder = { customerId: "bellwood", placedBy: "maya", placedOn: "2026-12-18", status: "sent", total: 10, lines: [{ sku: "NOT-A-SKU", qty: 1, casePrice: 10 }] };
  await assert.rejects(store.addOrder(bad, []));
  assert.equal((await store.orders("bellwood")).length, before);
});

test("an order is approved once; a second approver, another account or a sent order changes nothing", async () => {
  const approved = await store.decide("NF-10561", "bellwood", "sent", "daniel");
  assert.equal(approved?.status, "sent");
  assert.equal(approved?.approvedBy, "daniel");
  assert.equal(await store.decide("NF-10561", "bellwood", "declined", "daniel"), undefined);
  assert.equal(await store.decide("NF-20001", "bellwood", "sent", "daniel"), undefined);
});

test("RLS: a buyer sees only their own restaurant", async () => {
  const mine = await asUser(UUID.maya, "select distinct customer_id from orders");
  assert.deepEqual(mine.map((r) => r.customer_id), ["bellwood"]);
  const theirs = await asUser(UUID.harborBuyer, "select id from orders");
  assert.deepEqual(theirs.map((r) => r.id), ["NF-20001"]);
  const lines = await asUser(UUID.harborBuyer, "select distinct order_id from order_lines");
  assert.deepEqual(lines.map((r) => r.order_id), ["NF-20001"]);
  const people = await asUser(UUID.harborBuyer, "select id from people order by id");
  assert.deepEqual(people.map((r) => r.id), ["sam"]);
});

test("RLS: the rep sees the customers they manage and how they answered offers; buyers do not", async () => {
  const accounts = await asUser(UUID.priya, "select id from customers order by id");
  assert.deepEqual(accounts.map((r) => r.id), ["alder", "bellwood", "fenwick", "harbor", "millstreet", "quarry"]);
  assert.equal((await asUser(UUID.priya, "select count(*)::int as n from orders where customer_id = 'harbor'"))[0].n, 1);
  assert.ok((await asUser(UUID.priya, "select id from replacement_decisions")).length > 0);
  assert.equal((await asUser(UUID.maya, "select id from replacement_decisions")).length, 0);
});

test("RLS: nobody writes from the browser, and signed-out users see nothing", async () => {
  await assert.rejects(asUser(UUID.maya, "insert into orders (customer_id, placed_by, status, total) values ('bellwood', 'maya', 'sent', 1)"));
  const changed = await asUser(UUID.maya, "update orders set total = 1 where customer_id = 'bellwood' returning id");
  assert.equal(changed.length, 0);
  assert.equal((await asUser("", "select id from orders")).length, 0);
});

test("orders of several customers come back together, newest first", async () => {
  const orders = await store.ordersOf(["harbor", "bellwood"]);
  assert.deepEqual(new Set(orders.map((o) => o.customerId)), new Set(["harbor", "bellwood"]));
  assert.deepEqual(orders.map((o) => o.placedOn), orders.map((o) => o.placedOn).toSorted().reverse());
  assert.deepEqual((await store.ordersOf(["harbor"])).map((o) => o.id), ["NF-20001"]);
  assert.deepEqual(await store.ordersOf([]), []);
});

test("the margin floor starts at 15% in both stores and keeps who changed it", async () => {
  const memory = memoryStore();
  for (const s of [store, memory]) {
    assert.deepEqual(await s.marginFloor(), { floor: 0.15 });
    assert.deepEqual(await s.setMarginFloor(0.1825, "helen"), { floor: 0.1825, setBy: "helen" });
    assert.deepEqual(await s.marginFloor(), { floor: 0.1825, setBy: "helen" });
  }
  await assert.rejects(store.setMarginFloor(1, "helen"));
});

test("RLS: staff see the margin floor, restaurants do not, and nobody sets it from the browser", async () => {
  assert.equal((await asUser(UUID.priya, "select floor from margin_rule")).length, 1);
  assert.equal((await asUser(UUID.helen, "select floor from margin_rule")).length, 1);
  assert.equal((await asUser(UUID.maya, "select floor from margin_rule")).length, 0);
  assert.equal((await asUser(UUID.helen, "update margin_rule set floor = 0 returning floor")).length, 0);
});

test("RLS: the owner sees every account, and no table holds a cost", async () => {
  assert.equal((await asUser(UUID.helen, "select id from customers")).length, 6);
  assert.ok((await asUser(UUID.helen, "select id from orders where customer_id = 'harbor'")).length > 0);
  const costs = await db.query("select table_name from information_schema.columns where table_schema = 'public' and column_name like '%cost%'");
  assert.deepEqual(costs, []);
});

test("Claude is called up to the daily limit in both stores, and a new day starts again", async () => {
  for (const s of [store, memoryStore()]) {
    assert.deepEqual([await s.takeAiCall("2026-12-18", 2), await s.takeAiCall("2026-12-18", 2), await s.takeAiCall("2026-12-18", 2)], [true, true, false]);
    assert.equal(await s.takeAiCall("2026-12-19", 2), true);
    assert.equal(await s.takeAiCall("2026-12-20", 0), false);
  }
});

test("each step of the work log is taken once in both stores, and only staff see it", async () => {
  const packed: WorkEntry = { kind: "packed", subject: "NF-10561", by: "priya", on: "2026-12-18", cases: { "GL-NIT-M": 10 } };
  const paid: WorkEntry = { kind: "paid", subject: "NF-10391", by: "helen", on: "2026-12-18" };
  for (const s of [store, memoryStore()]) {
    assert.deepEqual([await s.addWork(packed), await s.addWork({ ...packed, by: "helen" }), await s.addWork(paid)], [true, false, true]);
    assert.deepEqual(await s.workLog(), [packed, paid]);
  }
  assert.equal((await asUser(UUID.priya, "select id from work_log")).length, 2);
  assert.equal((await asUser(UUID.maya, "select id from work_log")).length, 0);
});

// Last, because it removes the orders the tests above work with.
test("a reset brings both stores back to the first orders, answers, floor and order number", async () => {
  const order: NewOrder = { customerId: "bellwood", placedBy: "maya", placedOn: "2026-12-18", status: "waiting", total: 64, lines: [{ sku: "GL-NIT-M", qty: 2, casePrice: 32 }] };
  for (const s of [store, memoryStore()]) {
    await s.addOrder(order, []);
    await s.setMarginFloor(0.3, "helen");
    await s.reset();
    assert.deepEqual(await s.orders("bellwood"), await memoryStore().orders("bellwood"));
    assert.equal((await s.decisions()).length, DECISIONS.length);
    assert.deepEqual(await s.workLog(), []);
    assert.deepEqual(await s.marginFloor(), { floor: 0.15 });
    assert.equal((await s.addOrder(order, [])).id, "NF-10561");
  }
});

test("the first visit of a new day starts the demo over, once", async () => {
  let day = "2026-12-26";
  const servers = [dailyStore(db, () => day), dailyStore(db, () => day)];
  const orderCount = async () => (await servers[1].orders("bellwood")).length;
  const paid: WorkEntry = { kind: "paid", subject: "NF-10560", by: "helen", on: "2026-12-18" };

  await Promise.all(servers.map((server) => server.workLog()));
  assert.equal(await orderCount(), ORDERS.length);
  await servers[0].addWork(paid);
  assert.deepEqual(await dailyStore(db, () => day).workLog(), [paid], "a server that wakes up later keeps the day's work");

  day = "2026-12-27";
  assert.deepEqual(await servers[1].workLog(), []);
  await servers[1].addWork(paid);
  assert.deepEqual(await servers[0].workLog(), [paid], "the second server does not start the day again");
});
