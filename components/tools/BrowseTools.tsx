"use client";

import Link from "next/link";
import { useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import { buttonClasses } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { PageHeader } from "@/components/ui/PageHeader";
import { ToolCatalogue } from "./ToolCatalogue";

export function BrowseTools() {
  const tools = useQuery(api.tools.list, {});

  return (
    <>
      <PageHeader
        title="Browse tools"
        description="See what your neighbors are willing to lend."
      />
      <ToolCatalogue
        tools={tools}
        emptyState={
          <EmptyState
            title="No tools listed yet"
            description="Got something sitting in the garage? List it and help a neighbor out."
            action={
              <Link href="/tools/new" className={buttonClasses("primary")}>
                List a tool
              </Link>
            }
          />
        }
      />
    </>
  );
}
