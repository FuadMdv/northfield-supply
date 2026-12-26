import postgres from "postgres";
import { MARGIN_FLOOR } from "./accounts";
import { FIRST_NEW_NUMBER, type MarginFloor, type OrderStore } from "./order-store";
import { DECISIONS, ORDERS } from "./seed";
import type { Decision, Order } from "./types";
import type { WorkEntry } from "./work";

// The order store on Postgres (Supabase in production). It takes any client that can run a query
// and a transaction, so the tests run the same SQL on PGlite, an in-process Postgres.

export type Query = (text: string, params?: unknown[]) => Promise<Record<string, unknown>[]>;
export type Db = { query: Query; transaction<T>(work: (query: Query) => Promise<T>): Promise<T> };

/** A connection for the server. Supabase's pooler needs prepared statements off. */
export function connect(url: string): Db {
  // Outside this computer the connection is always encrypted.
  const isLocal = ["localhost", "127.0.0.1"].includes(new URL(url).hostname);
  const sql = postgres(url, { prepare: false, max: 5, ssl: isLocal ? false : "require" });
  const run = (client: postgres.Sql | postgres.TransactionSql): Query => (text, params = []) =>
    client.unsafe(text, params as postgres.ParameterOrJSON<never>[]) as unknown as Promise<Record<string, unknown>[]>;
  return {
    query: run(sql),
    transaction: (work) => sql.begin((tx) => work(run(tx))) as Promise<never>,
  };
}

// One order with its lines, in the shape the app uses. Numbers come back from numeric columns as
// text, so they are cast; dates are formatted as plain ISO dates.
const ORDER_COLUMNS = `
  o.id, o.customer_id, o.placed_by, to_char(o.placed_on, 'YYYY-MM-DD') as placed_on, o.status,
  o.total::float8 as total, o.approved_by,
  coalesce((
    select json_agg(json_build_object('sku', l.sku, 'qty', l.qty, 'casePrice', l.case_price::float8) order by l.position)
    from order_lines l where l.order_id = o.id
  ), '[]') as lines`;

function toOrder(row: Record<string, unknown>): Order {
  const lines = typeof row.lines === "string" ? JSON.parse(row.lines) : row.lines;
  return {
    id: row.id as string,
    customerId: row.customer_id as string,
    placedBy: row.placed_by as string,
    placedOn: row.placed_on as string,
    status: row.status as Order["status"],
    lines: lines as Order["lines"],
    total: row.total as number,
    ...(row.approved_by ? { approvedBy: row.approved_by as string } : {}),
  };
}

const toMarginFloor = (row: Record<string, unknown>): MarginFloor => ({
  floor: row.floor as number,
  ...(row.set_by ? { setBy: row.set_by as string } : {}),
});

async function addLines(query: Query, orderId: string, lines: Order["lines"]) {
  for (const [position, line] of lines.entries()) {
    await query(`insert into order_lines (order_id, position, sku, qty, case_price) values ($1, $2, $3, $4, $5)`, [orderId, position, line.sku, line.qty, line.casePrice]);
  }
}

async function addDecisions(query: Query, decisions: Decision[]) {
  for (const d of decisions) {
    await query(
      `insert into replacement_decisions (customer_id, discontinued_sku, offered_sku, accepted, decided_on) values ($1, $2, $3, $4, $5)`,
      [d.customerId, d.discontinuedSku, d.offeredSku, d.accepted, d.on],
    );
  }
}

export function postgresStore(db: Db): OrderStore {
  return {
    async orders(customerId) {
      const rows = await db.query(`select ${ORDER_COLUMNS} from orders o where o.customer_id = $1 order by o.placed_on desc, o.id desc`, [customerId]);
      return rows.map(toOrder);
    },

    async ordersOf(customerIds) {
      // One text parameter works the same in both clients; customer ids have no commas.
      const rows = await db.query(
        `select ${ORDER_COLUMNS} from orders o where o.customer_id = any(string_to_array($1, ',')) order by o.placed_on desc, o.id desc`,
        [customerIds.join(",")],
      );
      return rows.map(toOrder);
    },

    async addOrder(order, decisions) {
      return db.transaction(async (query) => {
        const [{ id }] = await query(
          `insert into orders (customer_id, placed_by, placed_on, status, total) values ($1, $2, $3, $4, $5) returning id`,
          [order.customerId, order.placedBy, order.placedOn, order.status, order.total],
        );
        await addLines(query, id as string, order.lines);
        await addDecisions(query, decisions);
        return { ...order, id: id as string };
      });
    },

    async decide(id, customerId, status, approvedBy) {
      // The status check sits in the update itself, so a second approver finds nothing to change.
      const updated = await db.query(
        `update orders set status = $3, approved_by = $4 where id = $1 and customer_id = $2 and status = 'waiting' returning id`,
        [id, customerId, status, approvedBy],
      );
      if (updated.length === 0) return undefined;
      const [row] = await db.query(`select ${ORDER_COLUMNS} from orders o where o.id = $1`, [id]);
      return toOrder(row);
    },

    async decisions() {
      const rows = await db.query(
        `select customer_id, discontinued_sku, offered_sku, accepted, to_char(decided_on, 'YYYY-MM-DD') as decided_on from replacement_decisions order by decided_on desc, id desc`,
      );
      return rows.map((r): Decision => ({
        customerId: r.customer_id as string,
        discontinuedSku: r.discontinued_sku as string,
        offeredSku: r.offered_sku as string,
        accepted: r.accepted as boolean,
        on: r.decided_on as string,
      }));
    },

    async marginFloor() {
      const [row] = await db.query(`select floor::float8 as floor, set_by from margin_rule`);
      return toMarginFloor(row);
    },

    async setMarginFloor(floor, setBy) {
      const [row] = await db.query(`update margin_rule set floor = $1, set_by = $2, set_at = now() returning floor::float8 as floor, set_by`, [floor, setBy]);
      return toMarginFloor(row);
    },

    async takeAiCall(day, limit) {
      // One statement, so two visitors at the same moment cannot both take the last call.
      const taken = await db.query(
        `insert into ai_calls as a (day, calls) select $1::date, 1 where $2::int > 0
         on conflict (day) do update set calls = a.calls + 1 where a.calls < $2::int returning calls`,
        [day, limit],
      );
      return taken.length > 0;
    },

    async workLog() {
      const rows = await db.query(`select kind, subject, person_id, to_char(done_on, 'YYYY-MM-DD') as done_on, cases::text as cases from work_log order by id`);
      return rows.map((r): WorkEntry => ({
        kind: r.kind as WorkEntry["kind"],
        subject: r.subject as string,
        by: r.person_id as string,
        on: r.done_on as string,
        ...(r.cases ? { cases: JSON.parse(r.cases as string) } : {}),
      }));
    },

    async addWork({ kind, subject, by, on, cases }) {
      const added = await db.query(
        `insert into work_log (kind, subject, person_id, done_on, cases) values ($1, $2, $3, $4, $5::text::jsonb) on conflict (kind, subject) do nothing returning id`,
        [kind, subject, by, on, cases ? JSON.stringify(cases) : null],
      );
      return added.length > 0;
    },

    reset: () => db.transaction(putFirstOrdersBack),
  };
}

async function putFirstOrdersBack(query: Query) {
  await query(`delete from work_log`);
  await query(`delete from orders`); // the lines go with their orders
  await query(`delete from replacement_decisions`);
  for (const o of ORDERS) {
    await query(
      `insert into orders (id, customer_id, placed_by, placed_on, status, total, approved_by) values ($1, $2, $3, $4, $5, $6, $7)`,
      [o.id, o.customerId, o.placedBy, o.placedOn, o.status, o.total, o.approvedBy ?? null],
    );
    await addLines(query, o.id, o.lines);
  }
  await addDecisions(query, DECISIONS);
  await query(`select setval('order_number', $1::int, false)`, [FIRST_NEW_NUMBER]);
  await query(`update margin_rule set floor = $1, set_by = null, set_at = now()`, [MARGIN_FLOOR]);
}

const RESET_HOUR_UTC = 8;
const demoDay = () => new Date(Date.now() - RESET_HOUR_UTC * 3_600_000).toISOString().slice(0, 10);

/** The store of the public demo: the first visit of a new day puts the first orders back. */
export function dailyStore(db: Db, today = demoDay): OrderStore {
  const store = postgresStore(db);
  let openedOn = "";

  async function startDay() {
    const day = today();
    if (openedOn === day) return;
    await db.transaction(async (query) => {
      // The update locks the row, so of several servers only one puts the orders back.
      const started = await query(`update demo_day set day = $1::date where day < $1::date returning day`, [day]);
      if (started.length > 0) await putFirstOrdersBack(query);
    });
    openedOn = day;
  }

  return new Proxy(store, {
    get(target, name) {
      const method = Reflect.get(target, name);
      if (typeof method !== "function") return method;
      return async (...values: unknown[]) => {
        await startDay();
        return method.apply(target, values);
      };
    },
  });
}
