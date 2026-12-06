"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import { buttonClasses } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { PageHeader } from "@/components/ui/PageHeader";
import { isCategory } from "@/lib/labels";
import { CategoryChips } from "./CategoryChips";
import { ToolCard, ToolGridSkeleton } from "./ToolCard";

export function BrowseTools() {
  const param = useSearchParams().get("category");
  const category = isCategory(param) ? param : null;
  const tools = useQuery(api.tools.list, category ? { category } : {});

  return (
    <>
      <PageHeader
        title="Browse tools"
        description="See what your neighbors are willing to lend."
        action={
          <Link href="/tools/new" className={buttonClasses("primary")}>
            List a tool
          </Link>
        }
      />
      <div className="mb-6">
        <CategoryChips basePath="/dashboard" active={category} />
      </div>
      {tools === undefined ? (
        <ToolGridSkeleton />
      ) : tools.length === 0 ? (
        <EmptyState
          title={category ? "No tools in this category yet" : "No tools listed yet"}
          description="Got something sitting in the garage? List it and help a neighbor out."
          action={
            <Link href="/tools/new" className={buttonClasses("primary")}>
              List a tool
            </Link>
          }
        />
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {tools.map((t) => (
            <li key={t._id} className="flex">
              <div className="flex-1 [&>a]:h-full">
                <ToolCard
                  id={t._id}
                  name={t.name}
                  category={t.category}
                  condition={t.condition}
                  available={t.available}
                  photoUrl={t.photoUrl}
                  owner={t.owner}
                />
              </div>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
