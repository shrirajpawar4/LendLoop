import { Suspense } from "react";
import { BrowseTools } from "@/components/tools/BrowseTools";
import { PageSkeleton } from "@/components/ui/Skeleton";

export default function DashboardPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <BrowseTools />
    </Suspense>
  );
}
