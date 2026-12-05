import Link from "next/link";
import { CATEGORIES, CATEGORY_LABELS, type Category } from "@/lib/labels";

/** Filter chips driven by the `category` URL search param. */
export function CategoryChips({ basePath, active }: { basePath: string; active: Category | null }) {
  const chip = (selected: boolean) =>
    `rounded-full border px-3.5 py-1.5 text-sm transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent ${
      selected
        ? "border-accent bg-accent text-accent-fg"
        : "border-line-strong bg-panel text-ink hover:bg-surface"
    }`;
  return (
    <nav aria-label="Filter by category" className="flex flex-wrap gap-2">
      <Link href={basePath} className={chip(active === null)} aria-current={active === null ? "true" : undefined}>
        All
      </Link>
      {CATEGORIES.map((c) => (
        <Link
          key={c}
          href={`${basePath}?category=${c}`}
          className={chip(active === c)}
          aria-current={active === c ? "true" : undefined}
        >
          {CATEGORY_LABELS[c]}
        </Link>
      ))}
    </nav>
  );
}
