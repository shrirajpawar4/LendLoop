"use client";

import { useSearchParams } from "next/navigation";
import { useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import { EmptyState } from "@/components/ui/EmptyState";
import { CategoryChips } from "./CategoryChips";
import { ToolCard, ToolGridSkeleton } from "./ToolCard";
import { isCategory } from "@/lib/labels";

/** Landing-page grid: name, category and availability only. */
export function PublicToolGrid() {
  const param = useSearchParams().get("category");
  const category = isCategory(param) ? param : null;
  const tools = useQuery(api.tools.listPublic);
  const shown = tools?.filter((t) => category === null || t.category === category);

  return (
    <div className="space-y-6">
      <CategoryChips basePath="/" active={category} />
      {shown === undefined ? (
        <ToolGridSkeleton />
      ) : shown.length === 0 ? (
        <EmptyState
          title={category ? "Nothing in this category yet" : "No tools listed yet"}
          description="Neighbors are adding tools all the time. Check back soon, or be the first to list one."
        />
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {shown.map((t) => (
            <li key={t._id} className="flex">
              <div className="flex-1 [&>a]:h-full">
                <ToolCard id={t._id} name={t.name} category={t.category} available={t.available} photoUrl={t.photoUrl} />
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
