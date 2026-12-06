"use client";

import { useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useMutation, useQuery } from "convex/react";
import { ImagePlus, Pencil, Trash2 } from "lucide-react";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { AvailabilityBadge, Badge, TrustedBadge } from "@/components/ui/Badge";
import { BackLink } from "@/components/ui/BackLink";
import { buttonClasses } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { Skeleton } from "@/components/ui/Skeleton";
import { RequestForm } from "@/components/requests/RequestForm";
import { CATEGORY_LABELS, CONDITION_LABELS } from "@/lib/labels";
import { useMediaQuery } from "@/lib/useMediaQuery";
import { OwnerPanel } from "./OwnerPanel";
import { RequestSheet } from "./RequestSheet";
import { ToolPhoto } from "./ToolPhoto";

export function ToolDetailSkeleton() {
  return (
    <div role="status" aria-label="Loading tool" className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_24rem]">
      <div className="space-y-4">
        <Skeleton className="h-9 w-3/4" />
        <Skeleton className="h-6 w-2/3" />
        <Skeleton className="aspect-[4/3] w-full max-w-2xl rounded-xl" />
        <Skeleton className="h-24 w-full max-w-2xl" />
      </div>
      <Skeleton className="hidden h-[34rem] lg:block" />
    </div>
  );
}

export function ToolDetail() {
  const { id } = useParams<{ id: string }>();
  const toolId = id as Id<"tools">;
  const router = useRouter();
  const tool = useQuery(api.tools.get, { toolId });
  const remove = useMutation(api.tools.remove);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const wide = useMediaQuery("(min-width: 1024px)");

  if (tool === undefined) {
    return (
      <div>
        <BackLink href="/dashboard">Browse</BackLink>
        <ToolDetailSkeleton />
      </div>
    );
  }

  return (
    <div className={tool.isOwner ? "" : "max-lg:pb-24"}>
      <BackLink href={tool.isOwner ? "/my-listings" : "/dashboard"}>{tool.isOwner ? "My tools" : "Browse"}</BackLink>
      <div className="mt-2 grid gap-8 lg:grid-cols-[minmax(0,1fr)_24rem] lg:gap-10">
        <div className="min-w-0 space-y-6">
          <header className="space-y-3">
            <div className="flex items-start justify-between gap-3">
              <h1 className="text-h1 lg:text-[2.25rem]">{tool.name}</h1>
              {tool.isOwner && (
                <Link href={`/tools/${tool._id}/edit`} className={`${buttonClasses("secondary", "sm")} shrink-0`}>
                  <Pencil className="h-4 w-4" aria-hidden="true" />
                  Edit
                </Link>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Badge>{CATEGORY_LABELS[tool.category]}</Badge>
              <Badge>Condition: {CONDITION_LABELS[tool.condition]}</Badge>
              <AvailabilityBadge available={tool.available} />
            </div>
            <p className="flex flex-wrap items-center gap-2 text-small text-muted">
              {tool.isOwner ? (
                <span className="font-medium text-ink">Listed by you</span>
              ) : (
                <>
                  Lent by <span className="font-medium text-ink">{tool.owner.name}</span>
                  {tool.owner.isTrustedLender && <TrustedBadge />}
                </>
              )}
            </p>
          </header>

          <ToolPhoto
            photoUrl={tool.photoUrl}
            name={tool.name}
            category={tool.category}
            ratio={tool.photoUrl ? "aspect-[4/3] sm:aspect-[16/10]" : "aspect-[16/8] sm:aspect-[16/6]"}
            eager
            className="rounded-xl border border-line"
          />

          {tool.isOwner && !tool.photoUrl && (
            <Card className="flex items-center gap-4 bg-accent-soft/50">
              <ImagePlus className="h-6 w-6 shrink-0 text-accent-ink" aria-hidden="true" />
              <div className="min-w-0 flex-1">
                <p className="text-small font-semibold">Add a photo</p>
                <p className="text-small text-muted">Neighbors recognise a tool faster when they can see it.</p>
              </div>
              <Link href={`/tools/${tool._id}/edit`} className={`${buttonClasses("secondary", "sm")} shrink-0`}>
                Add photo
              </Link>
            </Card>
          )}

          <section aria-labelledby="about-heading">
            <h2 id="about-heading" className="text-h3">
              About this tool
            </h2>
            <p className="mt-2 max-w-prose whitespace-pre-wrap text-body text-ink/90">
              {tool.description || "The owner hasn't added a description."}
            </p>
          </section>
        </div>

        <aside className="lg:sticky lg:top-20 lg:self-start">
          {tool.isOwner ? (
            <Card className="space-y-5">
              <h2 className="text-h3">Requests and loans</h2>
              <OwnerPanel toolId={toolId} />
              <div className="border-t border-line pt-3">
                <button
                  type="button"
                  onClick={() => setConfirmDelete(true)}
                  className="inline-flex min-h-11 items-center gap-2 rounded-md text-small font-medium text-danger-ink hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-danger"
                >
                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                  Delete this listing
                </button>
              </div>
            </Card>
          ) : wide ? (
            <Card className="space-y-4">
              <h2 className="text-h3">Request to borrow</h2>
              <RequestForm toolId={toolId} />
            </Card>
          ) : null}
        </aside>
      </div>
      {!tool.isOwner && !wide && <RequestSheet toolId={toolId} toolName={tool.name} available={tool.available} />}
      <ConfirmDialog
        open={confirmDelete}
        title="Delete this tool?"
        description="Pending requests for it will be cancelled. A tool with active or upcoming loans can't be deleted. This can't be undone."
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
