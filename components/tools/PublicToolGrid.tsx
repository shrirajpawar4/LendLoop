"use client";

import { useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import { EmptyState } from "@/components/ui/EmptyState";
import { ToolCatalogue } from "./ToolCatalogue";

/** Landing-page catalogue: name, category, photo and availability only (no owner info). */
export function PublicToolGrid() {
  const tools = useQuery(api.tools.listPublic);
  return (
    <ToolCatalogue
      tools={tools}
      hash="#tools"
      emptyState={
        <EmptyState
          title="No tools listed yet"
          description="Neighbors are adding tools all the time. Check back soon, or be the first to list one."
        />
      }
    />
  );
}
