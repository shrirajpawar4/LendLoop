"use client";

import { useState } from "react";
import Link from "next/link";
import { useMutation, useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { AvailabilityBadge, Badge } from "@/components/ui/Badge";
import { Button, buttonClasses } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { EmptyState } from "@/components/ui/EmptyState";
import { PageHeader } from "@/components/ui/PageHeader";
import { ListSkeleton } from "@/components/ui/Skeleton";
import { CATEGORY_LABELS, CONDITION_LABELS } from "@/lib/labels";

export function MyListings() {
  const tools = useQuery(api.tools.listMine);
  const remove = useMutation(api.tools.remove);
  const [target, setTarget] = useState<{ id: Id<"tools">; name: string } | null>(null);

  return (
    <>
      <PageHeader
        title="My listings"
        description="Tools you're sharing with the neighborhood."
        action={
          <Link href="/tools/new" className={buttonClasses("primary")}>
            List a tool
          </Link>
        }
      />
      {tools === undefined ? (
        <ListSkeleton />
      ) : tools.length === 0 ? (
        <EmptyState
          title="You haven't listed anything yet"
          description="Lend a drill, a tent, a ladder. Your neighbors will thank you."
          action={
            <Link href="/tools/new" className={buttonClasses("primary")}>
              List your first tool
            </Link>
          }
        />
      ) : (
        <ul className="space-y-3">
          {tools.map((t) => (
            <li key={t._id}>
              <Card className="flex flex-wrap items-center justify-between gap-4">
                <div className="min-w-0 space-y-1.5">
                  <Link href={`/tools/${t._id}`} className="text-base font-semibold hover:text-accent-ink">
                    {t.name}
                  </Link>
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge>{CATEGORY_LABELS[t.category]}</Badge>
                    <span className="text-xs text-muted">{CONDITION_LABELS[t.condition]}</span>
                    <AvailabilityBadge available={t.available} />
                  </div>
                </div>
                <div className="flex gap-2">
                  <Link href={`/tools/${t._id}/edit`} className={buttonClasses("secondary", "sm")}>
                    Edit
                  </Link>
                  <Button variant="danger" size="sm" onClick={() => setTarget({ id: t._id, name: t.name })}>
                    Delete
                  </Button>
                </div>
              </Card>
            </li>
          ))}
        </ul>
      )}
      <ConfirmDialog
        open={target !== null}
        title={`Delete ${target?.name ?? "this tool"}?`}
        description="Pending requests for it will be cancelled. A tool with active or upcoming loans can't be deleted."
        confirmLabel="Delete tool"
        destructive
        onConfirm={async () => {
          if (target) await remove({ toolId: target.id });
        }}
        onClose={() => setTarget(null)}
      />
    </>
  );
}
