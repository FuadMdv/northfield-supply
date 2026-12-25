import { CupSoda, Hand, Package, SprayCan, Scroll } from "lucide-react";
import type { Category } from "@/lib/types";

const ICON = { Disposables: CupSoda, Gloves: Hand, Cleaning: SprayCan, Paper: Scroll, "Food storage": Package } satisfies Record<Category, unknown>;

export function CategoryIcon({ category }: { category: Category }) {
  const Icon = ICON[category];
  return <Icon className="icon" aria-hidden="true" />;
}
