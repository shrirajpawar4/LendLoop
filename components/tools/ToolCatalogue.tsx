"use client";

import { useState, type ReactNode } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { SearchX, Search, X } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { TOOL_GRID_CLASS, ToolGridSkeleton } from "@/components/ui/Skeleton";
import { CATEGORIES, CATEGORY_LABELS, isCategory, type Category, type Condition } from "@/lib/labels";
import { CategoryIcon } from "./CategoryIcon";
import { ToolCard } from "./ToolCard";

export type CatalogueTool = {
  _id: string;
  name: string;
  category: Category;
  available: boolean;
  photoUrl?: string | null;
  condition?: Condition;
  owner?: { name: string; isTrustedLender: boolean; isYou?: boolean };
  isMine?: boolean;
};

/**
 * Search + "Available now" + category chips + result count + card grid, over an already-authorized list.
 * Filtering is client-side (fine at MVP scale). Filter state lives in the URL (`q`, `category`, `available`)
 * and is updated with router.replace({ scroll: false }) so changing a filter never jumps the page.
 */
export function ToolCatalogue({
  tools,
  hash = "",
  stickyTop = "top-14",
  emptyState,
}: {
  tools: CatalogueTool[] | undefined;
  /** Kept on URL updates so the landing page stays at #tools. */
  hash?: string;
  stickyTop?: string;
  emptyState: ReactNode;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const categoryParam = params.get("category");
  const category = isCategory(categoryParam) ? categoryParam : null;
  const availableOnly = params.get("available") === "1";
  const [query, setQuery] = useState(params.get("q") ?? "");

  function update(next: { q?: string; category?: Category | null; available?: boolean }) {
    const p = new URLSearchParams(params.toString());
    const q = next.q ?? query;
    const cat = next.category === undefined ? category : next.category;
    const avail = next.available ?? availableOnly;
    if (q.trim()) p.set("q", q);
    else p.delete("q");
    if (cat) p.set("category", cat);
    else p.delete("category");
    if (avail) p.set("available", "1");
    else p.delete("available");
    const qs = p.toString();
    router.replace(`${pathname}${qs ? `?${qs}` : ""}${hash}`, { scroll: false });
  }

  const needle = query.trim().toLowerCase();
  const shown = tools?.filter(
    (t) =>
      (category === null || t.category === category) &&
      (!availableOnly || t.available) &&
      (needle === "" || t.name.toLowerCase().includes(needle)),
  );
  const filtered = category !== null || availableOnly || needle !== "";

  function clear() {
    setQuery("");
    update({ q: "", category: null, available: false });
  }

  const chip = (selected: boolean) =>
    `inline-flex h-11 shrink-0 items-center gap-1.5 rounded-full border px-4 text-small font-medium transition-colors lg:h-9 lg:px-3.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent ${
      selected
        ? "border-accent bg-accent text-accent-fg"
        : "border-line-strong bg-panel text-ink hover:bg-sunken"
    }`;

  return (
    <div>
      <div>
        <div className="relative sm:max-w-lg">
          <Search
            className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted"
            aria-hidden="true"
          />
          <input
            type="search"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              update({ q: e.target.value });
            }}
            aria-label="Search tools by name"
            placeholder="Search tools by name"
            className="h-11 w-full rounded-md border border-line-strong bg-panel pl-10 pr-10 text-ink shadow-xs placeholder:text-muted focus-visible:border-accent focus-visible:outline-2 focus-visible:outline-accent"
          />
          {query && (
            <button
              type="button"
              aria-label="Clear search"
              onClick={() => {
                setQuery("");
                update({ q: "" });
              }}
              className="absolute right-1 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-md text-muted hover:text-ink"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>

      <div className={`sticky ${stickyTop} z-20 -mx-4 mt-3 bg-surface/95 px-4 py-2 backdrop-blur-sm sm:-mx-6 sm:px-6`}>
        <nav aria-label="Filter by category" className="no-scrollbar flex gap-2 overflow-x-auto">
          <button type="button" className={chip(category === null)} aria-pressed={category === null} onClick={() => update({ category: null })}>
            All
          </button>
          {CATEGORIES.map((c) => (
            <button
              key={c}
              type="button"
              className={chip(category === c)}
              aria-pressed={category === c}
              onClick={() => update({ category: category === c ? null : c })}
            >
              <CategoryIcon category={c} className="h-4 w-4" />
              {CATEGORY_LABELS[c]}
            </button>
          ))}
        </nav>
      </div>

      <div className="mb-3 mt-1 flex min-h-11 items-center justify-between gap-3">
        <p className="text-small text-muted" aria-live="polite">
          {shown === undefined ? "Loading tools" : `${shown.length} ${shown.length === 1 ? "tool" : "tools"}`}
        </p>
        <div className="flex items-center gap-1">
          {filtered && (
            <Button variant="ghost" size="sm" onClick={clear}>
              Clear filters
            </Button>
          )}
        <label className="flex h-11 shrink-0 cursor-pointer items-center gap-2 rounded-md px-2 text-small font-medium lg:h-9 has-[:checked]:text-accent-ink">
          <input
            type="checkbox"
            checked={availableOnly}
            onChange={(e) => update({ available: e.target.checked })}
            className="h-5 w-5 accent-[#3b7656]"
          />
          Available now
        </label>
        </div>
      </div>

      {shown === undefined ? (
        <ToolGridSkeleton />
      ) : tools !== undefined && tools.length === 0 ? (
        emptyState
      ) : shown.length === 0 ? (
        <EmptyState
          icon={<SearchX className="h-5 w-5" strokeWidth={1.8} />}
          title="No tools match"
          description="Try a different search, or clear the filters to see everything on the shelf."
          action={<Button onClick={clear}>Clear filters</Button>}
        />
      ) : (
        <ul className={TOOL_GRID_CLASS}>
          {shown.map((t) => (
            <li key={t._id} className="min-w-0">
              <ToolCard
                id={t._id}
                name={t.name}
                category={t.category}
                condition={t.condition}
                available={t.available}
                photoUrl={t.photoUrl}
                owner={t.owner}
                isMine={t.isMine}
              />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
