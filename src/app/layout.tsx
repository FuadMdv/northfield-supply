import type { Metadata } from "next";
import "./globals.css";
import "./styles/shell.css";
import "./styles/shared.css";
import "./styles/home.css";
import "./styles/overview.css";
import "./styles/order.css";
import "./styles/catalog.css";
import "./styles/customers.css";
import "./styles/account.css";

export const metadata: Metadata = {
  title: "Northfield Supply — Wholesale ordering",
  description: "B2B ordering portal for a food-service wholesaler: reorder with today's prices and stock, replacements for discontinued items, approvals.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
