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
import "./styles/operations.css";

export const metadata: Metadata = {
  title: "Northfield Supply — Wholesale orders, stock and payments",
  description: "Software for a food-service wholesaler: customers reorder online, the warehouse packs the truck, stock is reordered in time and late invoices are seen.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
