"use client";

import { useCallback, useEffect, useState } from "react";
import { CalendarCheck, House, LayoutGrid, Package, Receipt, Settings, ShoppingCart, Truck, Users, Warehouse, type LucideIcon } from "lucide-react";
import { isStaff } from "@/lib/access";
import type { Choices, DraftLine } from "@/lib/reorder";
import type { Order } from "@/lib/types";
import { type Answer, type Preview, type Session, type View } from "@/components/session";
import { sendJson } from "@/components/ui";
import { Shell } from "@/components/Shell";
import { StaffHome } from "@/components/home/StaffHome";
import { OverviewView } from "@/components/overview/OverviewView";
import { OrderView } from "@/components/OrderView";
import { CatalogView } from "@/components/CatalogView";
import { OrdersView } from "@/components/OrdersView";
import { AccountView } from "@/components/AccountView";
import { CustomersView } from "@/components/customers/CustomersView";
import { CustomerView } from "@/components/customers/CustomerView";
import { WarehouseView } from "@/components/operations/WarehouseView";
import { PurchasingView } from "@/components/operations/PurchasingView";
import { PaymentsView } from "@/components/operations/PaymentsView";

type NavGroup = { group: string; items: { id: View; label: string; icon: LucideIcon }[] };

const ORDERING: NavGroup["items"] = [
  { id: "overview", label: "Overview", icon: LayoutGrid },
  { id: "reorder", label: "Friday order", icon: CalendarCheck },
  { id: "catalog", label: "Catalog", icon: Package },
  { id: "orders", label: "Deliveries", icon: Truck },
];
const SETTINGS: NavGroup = { group: "Settings", items: [{ id: "account", label: "Account", icon: Settings }] };

const COMPANY: NavGroup["items"] = [
  { id: "home", label: "Home", icon: House },
  { id: "office", label: "Customers", icon: Users },
  { id: "warehouse", label: "Warehouse", icon: Warehouse },
  { id: "purchasing", label: "Purchasing", icon: ShoppingCart },
  { id: "payments", label: "Payments", icon: Receipt },
];

/** Staff get the company's screens first; the ordering screens then belong to the customer they have open. */
const menuFor = (session: Session): NavGroup[] =>
  isStaff(session.user)
    ? [
        { group: "Northfield", items: COMPANY },
        { group: session.customer.name, items: ORDERING },
        SETTINGS,
      ]
    : [{ group: "Ordering", items: ORDERING }, SETTINGS];

export default function App() {
  const [session, setSession] = useState<Session | null>(null);
  // Null until something is opened: each person then starts on their own first screen.
  const [opened, setView] = useState<View | null>(null);
  // The customer a rep has opened from the list.
  const [customerId, setCustomerId] = useState<string | null>(null);
  const [last, setLast] = useState<Order | null>(null);
  const [draft, setDraft] = useState<DraftLine[]>([]);
  const [choices, setChoices] = useState<Choices>({});
  const [answers, setAnswers] = useState<Answer[]>([]);
  const [preview, setPreview] = useState<Preview | null>(null);
  // Opening the catalog from the menu starts it afresh, with or without a search, so the key changes every time.
  const [menuSearch, setMenuSearch] = useState({ query: "", key: 0 });
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const [sessionRes, reorderRes] = await Promise.all([fetch("/api/session"), fetch("/api/reorder")]);
      const next: Session = await sessionRes.json();
      const start: { last: Order | null; draft: DraftLine[] } = await reorderRes.json();
      setSession(next);
      setLast(start.last);
      setDraft(start.draft);
      setChoices({});
      setAnswers([]);
    } catch {
      setError("Could not load the portal. Refresh the page.");
    }
  }, []);

  // Only on first load; switching users calls load itself. load sets state after its fetches return.
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => void load(), [load]);

  // Rebuild on the server every time the cart or a choice changes: prices and stock live there.
  useEffect(() => {
    if (!session) return;
    let current = true;
    sendJson<Preview>("/api/reorder", "POST", { draft, choices })
      .then((next) => current && setPreview(next))
      .catch((e: Error) => current && setError(e.message));
    return () => {
      current = false;
    };
  }, [session, draft, choices]);

  function searchCatalog(query: string) {
    setMenuSearch((last) => ({ query, key: last.key + 1 }));
    setView("catalog");
  }

  function open(next: View) {
    setMenuSearch((last) => ({ query: "", key: last.key + 1 }));
    setView(next);
  }

  function openCustomer(id: string) {
    setCustomerId(id);
    setView("customer");
  }

  async function switchTo(userId: string) {
    await fetch("/api/session", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ userId }) });
    // The new person first, then their first screen: the old one would ask for data they may not see.
    await load();
    setView(null);
  }

  // Starting over also discards replacement decisions from the previous draft.
  function resetDraft(next: DraftLine[]) {
    setDraft(next);
    setChoices({});
    setAnswers([]);
  }

  // Set the cases of one item: changes the line in place, adds it at the end, or removes it at 0.
  const setQty = (sku: string, qty: number) =>
    setDraft((lines) => {
      if (qty <= 0) return lines.filter((l) => l.sku !== sku);
      if (lines.some((l) => l.sku === sku)) return lines.map((l) => (l.sku === sku ? { ...l, qty } : l));
      return [...lines, { sku, qty }];
    });

  // A choice of undefined means "ask again", so the key is dropped.
  function choose(sku: string, choice: string | null | undefined, answer?: Answer) {
    setChoices((all) => {
      const rest = Object.fromEntries(Object.entries(all).filter(([key]) => key !== sku));
      return choice === undefined ? rest : { ...rest, [sku]: choice };
    });
    if (answer) setAnswers((list) => [...list, answer]);
  }

  const staff = session !== null && isStaff(session.user);
  const view = opened ?? (staff ? "home" : "overview");

  return (
    <Shell nav={session ? menuFor(session) : []} view={view} session={session} onOpen={open} onSearch={searchCatalog} onSwitch={switchTo}>
      {error && <p className="error" role="alert">{error}</p>}
      {session && view === "home" && staff && <StaffHome key={session.user.id} user={session.user} />}
      {session && view === "overview" && <OverviewView session={session} last={last} preview={preview} onQty={setQty} onChoose={choose} go={open} />}
      {session && view === "reorder" && (
        <OrderView session={session} last={last} preview={preview} draft={draft} choices={choices} answers={answers} onDraft={setDraft} onResetDraft={resetDraft} onQty={setQty} onChoose={choose} onSent={load} go={open} />
      )}
      {session && view === "catalog" && (
        <CatalogView key={menuSearch.key} customerName={session.customer.name} blocked={session.customer.blocked} draft={draft} initialQuery={menuSearch.query} readOnly={staff} onQty={setQty} onOpenOrder={() => open("reorder")} />
      )}
      {session && view === "orders" && <OrdersView session={session} />}
      {session && view === "account" && <AccountView session={session} onSwitch={switchTo} />}
      {session && view === "office" && staff && <CustomersView onOpen={openCustomer} />}
      {session && view === "warehouse" && staff && <WarehouseView user={session.user} go={open} />}
      {session && view === "purchasing" && staff && <PurchasingView user={session.user} />}
      {session && view === "payments" && staff && <PaymentsView user={session.user} />}
      {session && view === "customer" && staff && customerId && <CustomerView customerId={customerId} user={session.user} onBack={() => open("office")} />}
    </Shell>
  );
}
