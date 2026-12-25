export const usd = (n: number, cents = false) =>
  n.toLocaleString("en-US", { style: "currency", currency: "USD", minimumFractionDigits: cents ? 2 : 0, maximumFractionDigits: cents ? 2 : 0 });

/** "+$18" or "−$5" for a change in money. */
export const signedUsd = (n: number) => `${n > 0 ? "+" : n < 0 ? "−" : ""}${usd(Math.abs(n))}`;

/** "Dec 11" from "2026-12-11"; noon avoids the date slipping a day across time zones. */
export const shortDate = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString("en-US", { month: "short", day: "numeric" });

/** "19%" from 0.19. */
export const percent = (share: number) => `${Math.round(share * 100)}%`;
