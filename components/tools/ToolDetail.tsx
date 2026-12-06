"use client";

import { useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useMutation, useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { AvailabilityBadge, Badge, TrustedBadge } from "@/components/ui/Badge";
import { buttonClasses, Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { Skeleton } from "@/components/ui/Skeleton";
import { RequestForm } from "@/components/requests/RequestForm";
import { CATEGORY_LABELS, CONDITION_LABELS } from "@/lib/labels";
import { ToolPhoto } from "./ToolPhoto";
import { BookedRanges } from "./BookedRanges";

export function ToolDetail() {
  const { id } = useParams<{ id: string }>();
  const toolId = id as Id<"tools">;
  const router = useRouter();
  const tool = useQuery(api.tools.get, { toolId });
  const remove = useMutation(api.tools.remove);
  const [confirmDelete, setConfirmDelete] = useState(false);

  if (tool === undefined) {
    return (
      <div className="space-y-4" role="status" aria-label="Loading tool">
        <Skeleton className="h-8 w-64" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  return (
    <div>
      <Link href="/dashboard" className="text-sm text-muted hover:text-ink">
        &larr; All tools
      </Link>
      <div className="mt-4 grid gap-8 lg:grid-cols-[1fr_22rem]">
        <div className="space-y-6">
          <ToolPhoto
            photoUrl={tool.photoUrl}
            name={tool.name}
            category={tool.category}
            className="max-w-xl rounded-lg border border-line"
          />
          <div className="space-y-3">
            <h1 className="text-3xl font-semibold tracking-tight">{tool.name}</h1>
            <div className="flex flex-wrap items-center gap-2">
              <Badge>{CATEGORY_LABELS[tool.category]}</Badge>
              <Badge tone="neutral">Condition: {CONDITION_LABELS[tool.condition]}</Badge>
              <AvailabilityBadge available={tool.available} />
            </div>
            <p className="flex flex-wrap items-center gap-2 text-sm text-muted">
              Lent by <span className="font-medium text-ink">{tool.owner.name}</span>
              {tool.owner.isTrustedLender && <TrustedBadge />}
            </p>
          </div>
          <section aria-labelledby="about-heading">
            <h2 id="about-heading" className="text-sm font-semibold">
              About this tool
            </h2>
            <p className="mt-1 whitespace-pre-wrap text-sm leading-relaxed text-ink/90">
              {tool.description || "The owner hasn't added a description."}
            </p>
          </section>
          <BookedRanges toolId={toolId} />
        </div>

        <aside>
          <Card className="space-y-4">
            {tool.isOwner ? (
              <>
                <h2 className="text-base font-semibold">This is your tool</h2>
                <p className="text-sm text-muted">
                  Edit the details any time. A tool with active or upcoming loans can&apos;t be deleted.
                </p>
                <div className="flex gap-2">
                  <Link href={`/tools/${tool._id}/edit`} className={buttonClasses("secondary")}>
                    Edit
                  </Link>
                  <Button variant="danger" onClick={() => setConfirmDelete(true)}>
                    Delete
                  </Button>
                </div>
              </>
            ) : (
              <>
                <h2 className="text-base font-semibold">Request to borrow</h2>
                <RequestForm toolId={toolId} />
              </>
            )}
          </Card>
        </aside>
      </div>
      <ConfirmDialog
        open={confirmDelete}
        title="Delete this tool?"
        description="Pending requests for it will be cancelled. This can't be undone."
        confirmLabel="Delete tool"
        destructive
        onConfirm={async () => {
          await remove({ toolId });
          router.push("/my-listings");
        }}
        onClose={() => setConfirmDelete(false)}
      />
    </div>
  );
}
