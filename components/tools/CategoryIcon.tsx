import { Car, CookingPot, Drill, Package, Sprout, Tent, type LucideIcon } from "lucide-react";
import type { Category } from "@/lib/labels";

export const CATEGORY_ICONS: Record<Category, LucideIcon> = {
  power_tools: Drill,
  garden: Sprout,
  kitchen: CookingPot,
  camping: Tent,
  automotive: Car,
  other: Package,
};

/** Soft tint + ink per category for photo-less tiles. */
export const CATEGORY_TINTS: Record<Category, string> = {
  power_tools: "bg-[#e9eef5] text-[#34506f]",
  garden: "bg-accent-soft text-accent-ink",
  kitchen: "bg-[#faeede] text-[#8a5a1c]",
  camping: "bg-[#e5efee] text-[#2c5e5a]",
  automotive: "bg-[#efe9ee] text-[#6a3f5c]",
  other: "bg-sunken text-muted",
};

export function CategoryIcon({ category, className = "h-5 w-5" }: { category: Category; className?: string }) {
  const Icon = CATEGORY_ICONS[category];
  return <Icon className={className} strokeWidth={1.6} aria-hidden="true" />;
}
