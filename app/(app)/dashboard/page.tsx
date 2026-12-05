import { Suspense } from "react";
import { BrowseTools } from "@/components/tools/BrowseTools";
import { ToolGridSkeleton } from "@/components/tools/ToolCard";

export default function DashboardPage() {
  return (
    <Suspense fallback={<ToolGridSkeleton />}>
      <BrowseTools />
    </Suspense>
  );
}
