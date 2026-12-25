"use client";

import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { ChevronsUpDown, Menu as MenuIcon, Search, type LucideIcon } from "lucide-react";
import { Initials } from "./Initials";
import { ROLE_LABEL, type Session, type View } from "./session";

type MenuProps = {
  nav: { group: string; items: { id: View; label: string; icon: LucideIcon }[] }[];
  view: View;
  session: Session | null;
  onOpen: (view: View) => void;
  onSearch: (query: string) => void;
  onSwitch: (userId: string) => void;
};

/** The menu and the page. On a phone the menu opens from the top bar. */
export function Shell({ children, ...menu }: MenuProps & { children: ReactNode }) {
  const phoneMenu = useRef<HTMLDialogElement>(null);
  const close = () => phoneMenu.current?.close();

  return (
    <div className="app">
      <Menu {...menu} />
      <header className="phone-bar">
        <Brand />
        <button className="icon-button" onClick={() => phoneMenu.current?.showModal()} aria-label="Open the menu"><MenuIcon className="icon" /></button>
      </header>
      <dialog ref={phoneMenu} className="phone-menu" aria-label="Menu" onClick={(e) => e.target === e.currentTarget && close()}>
        <Menu
          {...menu}
          onOpen={(view) => { close(); menu.onOpen(view); }}
          onSearch={(query) => { close(); menu.onSearch(query); }}
          onSwitch={(userId) => { close(); menu.onSwitch(userId); }}
        />
      </dialog>

      {/* The key starts every page at the top. */}
      <main className="main" key={`${menu.view}-${menu.session?.user.id}`}>
        <div className="page">{children}</div>
      </main>
    </div>
  );
}

function Brand() {
  return (
    <div className="brand">
      <svg viewBox="0 0 30 30" aria-hidden>
        <rect width="30" height="30" rx="9" fill="var(--accent)" />
        <path d="M10 21V9l10 12V9" fill="none" stroke="#fff" strokeWidth="3" strokeLinejoin="round" strokeLinecap="round" />
      </svg>
      Northfield Supply
    </div>
  );
}

function Menu({ nav, view, session, onOpen, onSearch, onSwitch }: MenuProps) {
  function search(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const query = String(new FormData(event.currentTarget).get("query")).trim();
    if (query) onSearch(query);
  }

  return (
    <aside className="menu">
      <Brand />
      <form className="menu-search" role="search" onSubmit={search}>
        <Search className="icon" strokeWidth={1.75} />
        <input name="query" placeholder="Search products" aria-label="Search products" />
      </form>
      <nav>
        {nav.map(({ group, items }) => (
          <div className="menu-group" key={group}>
            <h2>{group}</h2>
            {items.map(({ id, label, icon: ItemIcon }) => (
              <button key={id} className="menu-item" aria-current={view === id || (view === "customer" && id === "office") ? "page" : undefined} onClick={() => onOpen(id)}>
                <ItemIcon className="icon" />
                {label}
              </button>
            ))}
          </div>
        ))}
      </nav>
      {session && <Person session={session} onSwitch={onSwitch} />}
    </aside>
  );
}

/** Who is signed in; opens the list of people to switch to. */
function Person({ session, onSwitch }: { session: Session; onSwitch: (userId: string) => void }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const closeOutside = (e: PointerEvent) => !box.current?.contains(e.target as Node) && setOpen(false);
    window.addEventListener("pointerdown", closeOutside);
    return () => window.removeEventListener("pointerdown", closeOutside);
  }, [open]);

  return (
    <div className="person" ref={box} onKeyDown={(e) => e.key === "Escape" && setOpen(false)}>
      {open && (
        <ul aria-label="Switch person">
          {session.users.map((u) => (
            <li key={u.id}>
              <button aria-current={u.id === session.user.id ? "true" : undefined} onClick={() => { setOpen(false); onSwitch(u.id); }}>
                <Initials name={u.name} />
                <span><b>{u.name}</b><small>{ROLE_LABEL[u.role]}</small></span>
              </button>
            </li>
          ))}
        </ul>
      )}
      <button onClick={() => setOpen(!open)} aria-expanded={open}>
        <Initials name={session.user.name} />
        <span><b>{session.user.name}</b><small>{ROLE_LABEL[session.user.role]}</small></span>
        <ChevronsUpDown className="icon" />
      </button>
    </div>
  );
}
