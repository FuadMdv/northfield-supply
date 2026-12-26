import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { register } from "node:module";
import { test } from "node:test";
import { USERS } from "../src/lib/seed";

// The real route handlers, called as each demo person. Only the session cookie is replaced.

const session = globalThis as unknown as { signedInAs: string };
const COOKIES = "export const cookies = async () => ({ get: () => ({ value: globalThis.signedInAs }) })";
const HOOK = `export const resolve = (specifier, context, next) =>
  specifier === "next/headers" ? { url: ${JSON.stringify(`data:text/javascript,${COOKIES}`)}, shortCircuit: true } : next(specifier, context)`;
register(`data:text/javascript,${encodeURIComponent(HOOK)}`);

type Handler = (req: Request) => Promise<Response>;

async function call(route: string, userId: string, body?: unknown) {
  session.signedInAs = userId;
  const handlers: { GET: Handler; PATCH: Handler } = await import(`../src/app/api/${route}/route`);
  const res = body === undefined
    ? await handlers.GET(new Request("http://test"))
    : await handlers.PATCH(new Request("http://test", { method: "PATCH", body: JSON.stringify(body) }));
  return { status: res.status, body: await res.json() };
}

/** Every field name in a reply, at any depth. */
const fields = (value: unknown): string[] =>
  value && typeof value === "object" ? Object.entries(value).flatMap(([key, v]) => [key, ...fields(v)]) : [];

test("every demo person is covered by these tests", () => {
  assert.deepEqual(USERS.map((u) => u.role), ["buyer", "approver", "rep", "owner"]);
});

test("a restaurant gets no margins and no customer health", async () => {
  for (const userId of ["maya", "daniel"]) {
    for (const route of ["margins", "lapsed", "backoffice", "warehouse", "purchasing", "payments"]) assert.equal((await call(route, userId)).status, 403, `${userId} ${route}`);
  }
});

test("nothing a restaurant can load has a cost or margin in it", async () => {
  for (const userId of ["maya", "daniel"]) {
    for (const route of ["forecast", "spending", "orders", "catalog", "reorder", "session"]) {
      const reply = await call(route, userId);
      assert.equal(reply.status, 200);
      assert.deepEqual(fields(reply.body).filter((f) => /cost|margin|listPrice|floor/i.test(f)), [], `${userId} ${route}`);
    }
  }
});

test("a buyer's forecast is for their own restaurant; staff see their accounts", async () => {
  const customers = async (userId: string) => new Set((await call("forecast", userId)).body.forecasts.map((f: { customerId: string }) => f.customerId));
  assert.deepEqual(await customers("maya"), new Set(["bellwood"]));
  assert.equal((await customers("priya")).size, 6);
});

test("the lapsed list names Alder, who stopped, and not Quarry, who is only late", async () => {
  const { body } = await call("lapsed", "priya");
  assert.deepEqual(body.lapsed.map((l: { customerId: string }) => l.customerId), ["alder"]);
  assert.deepEqual(body.notEnoughOrders, []);
});

test("only the owner changes the floor, and it applies to every order at once", async () => {
  const belowFloor = async () => (await call("margins", "priya")).body.orders.filter((o: { belowFloor: boolean }) => o.belowFloor).length;
  const before = await belowFloor();

  for (const userId of ["maya", "daniel", "priya"]) assert.equal((await call("margins/floor", userId, { floor: 0 })).status, 403);
  for (const floor of [1, -0.1, "0.2", null]) assert.equal((await call("margins/floor", "helen", { floor })).status, 400);
  assert.equal(await belowFloor(), before);

  assert.deepEqual((await call("margins/floor", "helen", { floor: 0.2 })).body, { floor: 0.2, setBy: "helen" });
  assert.ok((await belowFloor()) > before);
  assert.equal((await call("backoffice", "priya")).body.marginFloor, 0.2);
});

test("cost data never reaches the browser bundle", () => {
  const src = new URL("../src/", import.meta.url);
  const seen = new Set<string>();
  const visit = (path: string) => {
    if (seen.has(path)) return;
    seen.add(path);
    const code = readFileSync(new URL(path, src), "utf8");
    for (const [, from] of code.matchAll(/^import (?!type )[^;]*? from "((?:@\/|\.)[^"]+)"/gm)) {
      const target = from.startsWith("@/") ? new URL(from.slice(2), src) : new URL(from, new URL(path, src));
      const file = [".ts", ".tsx"].map((ending) => target.href + ending).find((href) => readable(href));
      assert.ok(file, `${path} imports ${from}`);
      visit(file.slice(src.href.length));
    }
  };
  visit("app/page.tsx");
  assert.ok(seen.has("components/customers/CustomerView.tsx"));
  for (const file of ["costs", "sales", "invoices", "purchasing", "receivables", "warehouse"]) assert.ok(!seen.has(`lib/${file}.ts`), `${file}.ts is in the browser bundle`);
});

function readable(href: string) {
  try {
    return readFileSync(new URL(href)).length > 0;
  } catch {
    return false;
  }
}

test("replacements for another customer are only for the staff who manage them", async () => {
  session.signedInAs = "maya";
  const { POST }: { POST: Handler } = await import("../src/app/api/substitutes/route");
  const ask = (customerId: string) => POST(new Request("http://test", { method: "POST", body: JSON.stringify({ sku: "PC-2OZ", customerId }) }));
  assert.equal((await ask("alder")).status, 403);
  session.signedInAs = "priya";
  const { offers } = await (await ask("alder")).json();
  assert.equal(offers[0].product.sku, "PC-2OZ-S2");
});

type Truck = { id: string; customerId: string; status: string; overLimitBy?: number; lines: { sku: string; available: number }[] };
const truck = async (id: string): Promise<Truck> => (await call("warehouse", "helen")).body.orders.find((o: Truck) => o.id === id);
const everything = (o: Truck) => Object.fromEntries(o.lines.map((l) => [l.sku, l.available]));
const owes = async (customerId: string) =>
  (await call("payments", "helen")).body.invoices.filter((i: { customerId: string }) => i.customerId === customerId).reduce((sum: number, i: { amount: number }) => sum + i.amount, 0);

test("an order goes from the shelf to an invoice, one step after the other", async () => {
  const id = "INV-harbor-2026-12-16";
  const before = await owes("harbor");
  assert.equal((await call("warehouse", "priya", { step: "deliver", orderId: id })).status, 409, "not packed yet");
  assert.equal((await call("warehouse", "priya", { step: "pack", orderId: id, cases: { "PT-ROLL": 99 } })).status, 409, "more than the shelf has");
  assert.equal((await call("warehouse", "priya", { step: "pack", orderId: id, cases: { "CL-SS": 1 } })).status, 409, "not in the order");
  assert.equal((await call("warehouse", "maya", { step: "deliver", orderId: id })).status, 403);

  // One case of towels stays behind, so the invoice is a case smaller than the order.
  const cases = everything(await truck(id));
  assert.equal((await call("warehouse", "priya", { step: "pack", orderId: id, cases: { ...cases, "PT-ROLL": cases["PT-ROLL"] - 1 } })).status, 200);
  assert.equal((await call("warehouse", "helen", { step: "pack", orderId: id, cases })).status, 409, "packed twice");
  assert.equal(await owes("harbor"), before, "no invoice before the delivery");
  assert.equal((await call("warehouse", "priya", { step: "deliver", orderId: id })).status, 200);
  assert.equal(await owes("harbor"), before + 690 - 42);
});

test("an order over the credit limit waits for a payment or for the owner", async () => {
  const id = "INV-fenwick-2026-12-14";
  const order = await truck(id);
  assert.deepEqual([order.status, order.overLimitBy], ["held", 190]);
  assert.equal((await call("warehouse", "helen", { step: "pack", orderId: id, cases: everything(order) })).status, 409);
  assert.equal((await call("warehouse", "priya", { step: "release", orderId: id })).status, 403);

  assert.equal((await call("payments", "priya", { invoiceId: "INV-fenwick-2026-11-23" })).status, 200);
  assert.equal((await call("payments", "priya", { invoiceId: "INV-fenwick-2026-11-23" })).status, 409, "paid twice");
  assert.equal((await truck(id)).status, "to pack", "the payment lifts the hold");
});

test("the owner approves one order a day to a supplier, above its minimum", async () => {
  const plan = (await call("purchasing", "helen")).body;
  const cases = Object.fromEntries(plan.items.filter((i: { supplierId: string; suggested: number }) => i.supplierId === "cressfield" && i.suggested).map((i: { sku: string; suggested: number }) => [i.sku, i.suggested]));
  assert.equal((await call("purchasing", "priya", { supplierId: "cressfield", cases })).status, 403);
  assert.equal((await call("purchasing", "helen", { supplierId: "cressfield", cases: { "PT-ROLL": 5 } })).status, 409, "under the minimum");
  assert.equal((await call("purchasing", "helen", { supplierId: "cressfield", cases: { "GL-NIT-M": 100 } })).status, 409, "they sell no gloves");
  const after = (await call("purchasing", "helen", { supplierId: "cressfield", cases })).body;
  assert.deepEqual(after.items.find((i: { sku: string }) => i.sku === "PT-ROLL").onTheWay, { cases: cases["PT-ROLL"], on: "2026-12-27" });
  assert.equal((await call("purchasing", "helen", { supplierId: "cressfield", cases })).status, 409, "ordered twice");
});

test("only the nightly job with the secret resets the demo", async () => {
  const { GET }: { GET: Handler } = await import("../src/app/api/reset/route");
  const reset = async (authorization?: string) => (await GET(new Request("http://test", { headers: authorization ? { authorization } : {} }))).status;
  assert.equal(await reset("Bearer undefined"), 401);
  process.env.CRON_SECRET = "test-secret";
  assert.equal(await reset(), 401);
  assert.equal(await reset("Bearer wrong"), 401);
  assert.equal(await reset("Bearer test-secret"), 200);
  delete process.env.CRON_SECRET;
});
