import assert from "node:assert/strict";
import { test } from "node:test";
import { demoErp } from "@/lib/erp";
import { draftFrom, rebuild } from "@/lib/reorder";
import { ORDERS } from "@/lib/seed";
import { fridayFromDraft, fridayFromOrder, itemWeeks } from "@/lib/weeks";

const past = ORDERS.toReversed();
const weeksWith = (choices: Record<string, string | null>) =>
  itemWeeks(past, fridayFromDraft(rebuild("bellwood", draftFrom(ORDERS[0]), choices, demoErp).lines));

test("each week on the board adds up to the order of that week", () => {
  const items = weeksWith({});
  past.forEach((order, week) => {
    const total = items.reduce((sum, i) => sum + (i.past[week]?.qty ?? 0) * (i.past[week]?.price ?? 0), 0);
    assert.equal(total, order.total);
  });
});

test("an item bought before but not this week stays on the board, after this week's items", () => {
  const items = weeksWith({});
  assert.equal(items.at(-1)?.sku, "NP-DIN");
  assert.equal(items.at(-1)?.friday, null);
});

test("a replacement continues the row of the item it stands in for", () => {
  const cups = weeksWith({ "PC-2OZ": "PC-2OZ-S2" }).filter((i) => i.sku.startsWith("PC-2OZ"));
  assert.equal(cups.length, 1);
  assert.equal(cups[0].friday?.standIn?.sku, "PC-2OZ-S2");
  assert.equal(cups[0].past.at(-1)?.qty, 6);
});

test("cases that miss Friday are counted separately", () => {
  const wipes = weeksWith({}).find((i) => i.sku === "SW-FC");
  assert.deepEqual([wipes?.friday?.qty, wipes?.friday?.late], [12, 5]);
});

test("once sent, the order keeps the replacement in the old row and the cases that miss Friday", () => {
  const today = rebuild("bellwood", draftFrom(ORDERS[0]), { "PC-2OZ": "PC-2OZ-S2" }, demoErp).lines;
  const sent = { ...ORDERS[0], id: "sent", lines: today.map((l) => ({ sku: l.sku, qty: l.qty, casePrice: l.price })) };
  const friday = fridayFromOrder(sent, ORDERS[0], today);
  assert.equal(friday.get("PC-2OZ")?.standIn?.sku, "PC-2OZ-S2");
  assert.equal(friday.has("PC-2OZ-S2"), false);
  assert.equal(friday.get("SW-FC")?.late, 5);
});
