"use client";

import { useState } from "react";
import Link from "next/link";
import { useMutation, useQuery } from "convex/react";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { AvailabilityBadge, Badge } from "@/components/ui/Badge";
import { buttonClasses } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { EmptyState } from "@/components/ui/EmptyState";
import { OverflowMenu } from "@/components/ui/OverflowMenu";
import { PageHeader } from "@/components/ui/PageHeader";
import { ListSkeleton } from "@/components/ui/Skeleton";
import { ToolThumb } from "@/components/tools/ToolThumb";
import { CATEGORY_LABELS, CONDITION_LABELS } from "@/lib/labels";

export function MyListings() {
  const tools = useQuery(api.tools.listMine);
  const incoming = useQuery(api.requests.listIncoming);
  const remove = useMutation(api.tools.remove);
  const [target, setTarget] = useState<{ id: Id<"tools">; name: string } | null>(null);

  const waiting = new Map<string, number>();
  for (const r of incoming ?? []) waiting.set(r.toolId, (waiting.get(r.toolId) ?? 0) + 1);

  return (
    <>
      <PageHeader
        title="My tools"
        description="What you're sharing with the neighborhood."
        action={
          <Link href="/tools/new" className={`${buttonClasses("primary")} max-lg:hidden`}>
            <Plus className="h-4 w-4" aria-hidden="true" />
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
            <Link href="/tools/new" className={buttonClasses("primary", "lg")}>
              List your first tool
            </Link>
          }
        />
      ) : (
        <ul className="grid gap-3 lg:grid-cols-2">
          {tools.map((t) => {
            const n = waiting.get(t._id) ?? 0;
            return (
              <li key={t._id}>
                <Card className="relative flex items-center gap-4 p-3 transition-shadow focus-within:shadow-md hover:shadow-md sm:p-4">
                  <ToolThumb photoUrl={t.photoUrl} name={t.name} category={t.category} size="lg" />
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <h2 className="font-sans text-body font-semibold leading-snug">
                      <Link
                        href={`/tools/${t._id}`}
                        className="line-clamp-2 after:absolute after:inset-0 after:content-[''] hover:text-accent-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                      >
                        {t.name}
                      </Link>
                    </h2>
                    <p className="truncate text-[0.8125rem] text-muted">
                      {CATEGORY_LABELS[t.category]} · {CONDITION_LABELS[t.condition]}
                    </p>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <AvailabilityBadge available={t.available} />
                      {n > 0 && (
                        <Badge tone="warn">
                          {n} request{n === 1 ? "" : "s"} waiting
                        </Badge>
                      )}
                    </div>
                  </div>
                  <div className="relative z-10 flex shrink-0 items-center gap-1 max-sm:flex-col-reverse">
                    <Link href={`/tools/${t._id}/edit`} className={buttonClasses("secondary", "sm")}>
                      <Pencil className="h-4 w-4" aria-hidden="true" />
                      Edit
                    </Link>
                    <OverflowMenu
                      label={`More actions for ${t.name}`}
                      items={[
                        {
                          label: "Delete listing",
                          danger: true,
                          icon: <Trash2 className="h-4 w-4" aria-hidden="true" />,
                          onSelect: () => setTarget({ id: t._id, name: t.name }),
                        },
                      ]}
                    />
                  </div>
                </Card>
              </li>
            );
          })}
        </ul>
      )}
      <ConfirmDialog
        open={target !== null}
        title={`Delete ${target?.name ?? "this tool"}?`}
        description="Pending requests for it will be cancelled. A tool with active or upcoming loans can't be deleted. This can't be undone."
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
