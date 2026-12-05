"use client";

import { useDeferredValue, useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { Badge, StatusPill } from "@/components/ui/Badge";
import { Card } from "@/components/ui/Card";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { ErrorBoundary } from "@/components/ui/ErrorBoundary";
import { ErrorState, InlineError } from "@/components/ui/ErrorState";
import { Input } from "@/components/ui/Field";
import { PageHeader } from "@/components/ui/PageHeader";
import { ListSkeleton, Skeleton } from "@/components/ui/Skeleton";
import { formatDate, formatRange } from "@/lib/dates";
import { CATEGORY_LABELS } from "@/lib/labels";
import { useAction } from "@/lib/useAction";

const TABS = [
  { id: "listings", label: "Listings" },
  { id: "loans", label: "Loans" },
  { id: "lenders", label: "Lenders" },
  { id: "automation", label: "Automation" },
] as const;
type TabId = (typeof TABS)[number]["id"];

export function AdminPanel() {
  const me = useQuery(api.users.me);
  const [tab, setTab] = useState<TabId>("listings");

  if (me === undefined) return <Skeleton className="h-64 w-full" />;
  if (me === null || me.role !== "admin") {
    return <ErrorState title="Not authorized" message="This area is for LendLoop administrators only." />;
  }

  return (
    <>
      <PageHeader title="Admin" description="Moderate listings, review loans, and manage trusted lenders." />
      <div role="tablist" aria-label="Admin sections" className="mb-6 flex gap-1 overflow-x-auto border-b border-line">
        {TABS.map((t) => (
          <button
            key={t.id}
            role="tab"
            id={`tab-${t.id}`}
            aria-selected={tab === t.id}
            aria-controls={`panel-${t.id}`}
            tabIndex={tab === t.id ? 0 : -1}
            onClick={() => setTab(t.id)}
            onKeyDown={(e) => {
              const i = TABS.findIndex((x) => x.id === tab);
              const next = e.key === "ArrowRight" ? i + 1 : e.key === "ArrowLeft" ? i - 1 : null;
              if (next === null) return;
              const target = TABS[(next + TABS.length) % TABS.length];
              setTab(target.id);
              document.getElementById(`tab-${target.id}`)?.focus();
            }}
            className={`-mb-px whitespace-nowrap border-b-2 px-4 py-2.5 text-sm font-medium focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-accent ${
              tab === t.id ? "border-accent text-accent-ink" : "border-transparent text-muted hover:text-ink"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>
      <div role="tabpanel" id={`panel-${tab}`} aria-labelledby={`tab-${tab}`}>
        <ErrorBoundary resetKey={tab}>
          {tab === "listings" && <ListingsTab />}
          {tab === "loans" && <LoansTab />}
          {tab === "lenders" && <LendersTab />}
          {tab === "automation" && <AutomationTab />}
        </ErrorBoundary>
      </div>
    </>
  );
}

function ListingsTab() {
  const tools = useQuery(api.admin.listAllTools);
  const removeTool = useMutation(api.admin.removeTool);
  const [target, setTarget] = useState<{ id: Id<"tools">; name: string } | null>(null);

  if (tools === undefined) return <ListSkeleton />;
  if (tools.length === 0) return <EmptyState title="No listings" description="Nothing has been listed yet." />;
  return (
    <>
      <ul className="space-y-3">
        {tools.map((t) => (
          <li key={t._id}>
            <Card className="flex flex-wrap items-center justify-between gap-4">
              <div className="space-y-1">
                <p className="font-semibold">{t.name}</p>
                <p className="text-sm text-muted">
                  {t.owner.name}
                  {t.owner.email ? ` (${t.owner.email})` : ""} - listed {formatDate(new Date(t.createdAt).toISOString().slice(0, 10))}
                </p>
                <Badge>{CATEGORY_LABELS[t.category]}</Badge>
              </div>
              <Button variant="danger" size="sm" onClick={() => setTarget({ id: t._id, name: t.name })}>
                Remove
              </Button>
            </Card>
          </li>
        ))}
      </ul>
      <ConfirmDialog
        open={target !== null}
        title={`Remove ${target?.name ?? "this listing"}?`}
        description="The listing is deleted and its pending requests are cancelled. Tools with active or upcoming loans can't be removed."
        confirmLabel="Remove listing"
        destructive
        onConfirm={async () => {
          if (target) await removeTool({ toolId: target.id });
        }}
        onClose={() => setTarget(null)}
      />
    </>
  );
}

function LoansTab() {
  const loans = useQuery(api.admin.listAllLoans);
  if (loans === undefined) return <ListSkeleton />;
  if (loans.length === 0) return <EmptyState title="No loans yet" description="Approved requests will appear here." />;
  return (
    <ul className="space-y-3">
      {loans.map((l) => (
        <li key={l._id}>
          <Card className="flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-1">
              <p className="font-semibold">{l.toolName}</p>
              <p className="text-sm text-muted">
                {l.lender.name} to {l.borrower.name}
              </p>
              <p className="text-sm text-muted">{formatRange(l.startDate, l.endDate)}</p>
            </div>
            <StatusPill status={l.displayState} />
          </Card>
        </li>
      ))}
    </ul>
  );
}

function LenderRow({ u }: { u: { _id: Id<"users">; name: string; email: string; role: "admin" | "user"; isTrustedLender: boolean } }) {
  const setTrusted = useMutation(api.admin.setTrustedLender);
  const { busy, error, run } = useAction();
  return (
    <Card className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="flex items-center gap-2 font-semibold">
            {u.name}
            {u.role === "admin" && <Badge tone="info">Admin</Badge>}
          </p>
          <p className="text-sm text-muted">{u.email}</p>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={u.isTrustedLender}
          aria-label={`Trusted lender: ${u.name}`}
          disabled={busy}
          onClick={() => void run(() => setTrusted({ userId: u._id, isTrusted: !u.isTrustedLender }))}
          className="flex items-center gap-3 rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:opacity-60"
        >
          <span className="text-sm text-muted">Trusted</span>
          <span
            className={`relative h-6 w-11 rounded-full transition-colors ${u.isTrustedLender ? "bg-accent" : "bg-line-strong"}`}
          >
            <span
              className={`absolute top-0.5 h-5 w-5 rounded-full bg-white transition-all ${u.isTrustedLender ? "left-[1.375rem]" : "left-0.5"}`}
            />
          </span>
        </button>
      </div>
      <InlineError message={error} />
    </Card>
  );
}

function LendersTab() {
  const [text, setText] = useState("");
  const deferred = useDeferredValue(text);
  const users = useQuery(api.admin.searchUsers, { query: deferred });
  return (
    <div className="space-y-4">
      <div className="max-w-sm">
        <label htmlFor="lender-search" className="mb-1.5 block text-sm font-medium">
          Search members by name
        </label>
        <Input id="lender-search" type="search" value={text} onChange={(e) => setText(e.target.value)} placeholder="e.g. Maria" />
      </div>
      {users === undefined ? (
        <ListSkeleton rows={2} />
      ) : users.length === 0 ? (
        <EmptyState title="No members found" description="Try a different name." />
      ) : (
        <ul className="space-y-3">
          {users.map((u) => (
            <li key={u._id}>
              <LenderRow u={u} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function AutomationTab() {
  return (
    <EmptyState
      title="Automation is coming soon"
      description="Failed notification events and n8n workflow failures, with replay controls, will appear here once the automation pipeline arrives in Phase 4/5."
    />
  );
}
