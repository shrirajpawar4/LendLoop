"use client";

import { useDeferredValue, useState, type ReactNode } from "react";
import { useMutation, useQuery } from "convex/react";
import { Bell, CircleCheck, Search, Trash2, Users } from "lucide-react";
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
import { Tabs, tabPanelProps } from "@/components/ui/Tabs";
import { ToolThumb } from "@/components/tools/ToolThumb";
import { activityLabel, relativeTime } from "@/lib/activity";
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
      <Tabs label="Admin sections" idPrefix="admin" tabs={TABS} value={tab} onChange={setTab} />
      <div {...tabPanelProps("admin", tab)} className="outline-none">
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

// --- shared bits -------------------------------------------------------------------------------

function SearchBox({ label, value, onChange, placeholder }: { label: string; value: string; onChange: (v: string) => void; placeholder: string }) {
  return (
    <div className="relative mb-4 max-w-md">
      <label htmlFor={`search-${label}`} className="sr-only">
        {label}
      </label>
      <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden="true" />
      <Input
        id={`search-${label}`}
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="pl-9"
      />
    </div>
  );
}

function matches(text: string, ...fields: Array<string | null | undefined>) {
  const t = text.trim().toLowerCase();
  return t === "" || fields.some((f) => f?.toLowerCase().includes(t));
}

/** Relative time with the exact time on hover and for screen readers. */
function Rel({ at }: { at: number }) {
  const [now] = useState(() => Date.now());
  return (
    <time dateTime={new Date(at).toISOString()} title={new Date(at).toLocaleString()}>
      {relativeTime(at, now)}
    </time>
  );
}

const th = "px-4 py-2.5 text-left text-[0.8125rem] font-semibold text-muted";
const td = "px-4 py-3 align-middle text-small";

function DataTable({ label, head, children }: { label: string; head: ReactNode; children: ReactNode }) {
  return (
    <div className="hidden overflow-hidden rounded-lg border border-line bg-panel shadow-xs lg:block">
      <table aria-label={label} className="w-full border-collapse">
        <thead className="border-b border-line bg-sunken">
          <tr>{head}</tr>
        </thead>
        <tbody className="divide-y divide-line">{children}</tbody>
      </table>
    </div>
  );
}

function NoMatches() {
  return <EmptyState compact icon={<Search className="h-5 w-5" strokeWidth={1.8} />} title="Nothing matches" description="Try a different search." />;
}

// --- listings ---------------------------------------------------------------------------------

function ListingsTab() {
  const tools = useQuery(api.admin.listAllTools);
  const removeTool = useMutation(api.admin.removeTool);
  const [target, setTarget] = useState<{ id: Id<"tools">; name: string } | null>(null);
  const [text, setText] = useState("");

  if (tools === undefined) return <ListSkeleton />;
  if (tools.length === 0) return <EmptyState title="No listings" description="Nothing has been listed yet." />;
  const shown = tools.filter((t) => matches(text, t.name, t.owner.name, t.owner.email, CATEGORY_LABELS[t.category]));
  const listed = (ms: number) => formatDate(new Date(ms).toISOString().slice(0, 10));
  const removeBtn = (t: (typeof tools)[number]) => (
    <Button variant="secondary" size="sm" onClick={() => setTarget({ id: t._id, name: t.name })} aria-label={`Remove ${t.name}`}>
      <Trash2 className="h-4 w-4" aria-hidden="true" />
      Remove
    </Button>
  );

  return (
    <>
      <SearchBox label="Search listings" value={text} onChange={setText} placeholder="Search by tool, owner or category" />
      {shown.length === 0 ? (
        <NoMatches />
      ) : (
        <>
          <DataTable
            label="Listings"
            head={
              <>
                <th scope="col" className={th}>Tool</th>
                <th scope="col" className={th}>Category</th>
                <th scope="col" className={th}>Owner</th>
                <th scope="col" className={th}>Listed</th>
                <th scope="col" className={`${th} text-right`}>
                  <span className="sr-only">Actions</span>
                </th>
              </>
            }
          >
            {shown.map((t) => (
              <tr key={t._id}>
                <td className={td}>
                  <div className="flex items-center gap-3">
                    <ToolThumb photoUrl={t.photoUrl} name={t.name} category={t.category} />
                    <span className="font-semibold">{t.name}</span>
                  </div>
                </td>
                <td className={td}><Badge>{CATEGORY_LABELS[t.category]}</Badge></td>
                <td className={td}>
                  <p className="font-medium">{t.owner.name}</p>
                  {t.owner.email && <p className="text-[0.8125rem] text-muted">{t.owner.email}</p>}
                </td>
                <td className={`${td} text-muted`}>{listed(t.createdAt)}</td>
                <td className={`${td} text-right`}>{removeBtn(t)}</td>
              </tr>
            ))}
          </DataTable>
          <ul className="space-y-3 lg:hidden">
            {shown.map((t) => (
              <li key={t._id}>
                <Card className="space-y-3 p-3">
                  <div className="flex items-center gap-3">
                    <ToolThumb photoUrl={t.photoUrl} name={t.name} category={t.category} />
                    <div className="min-w-0 flex-1">
                      <p className="line-clamp-2 font-semibold">{t.name}</p>
                      <p className="truncate text-small text-muted">{t.owner.name}</p>
                      {t.owner.email && <p className="truncate text-[0.8125rem] text-muted">{t.owner.email}</p>}
                      <p className="text-[0.8125rem] text-muted">{CATEGORY_LABELS[t.category]} · listed {listed(t.createdAt)}</p>
                    </div>
                  </div>
                  {removeBtn(t)}
                </Card>
              </li>
            ))}
          </ul>
        </>
      )}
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

// --- loans ------------------------------------------------------------------------------------

function LoansTab() {
  const loans = useQuery(api.admin.listAllLoans);
  const [text, setText] = useState("");
  if (loans === undefined) return <ListSkeleton />;
  if (loans.length === 0) return <EmptyState title="No loans yet" description="Approved requests will appear here." />;
  const shown = loans.filter((l) => matches(text, l.toolName, l.lender.name, l.borrower.name, l.displayState));
  return (
    <>
      <SearchBox label="Search loans" value={text} onChange={setText} placeholder="Search by tool, lender or borrower" />
      {shown.length === 0 ? (
        <NoMatches />
      ) : (
        <>
          <DataTable
            label="Loans"
            head={
              <>
                <th scope="col" className={th}>Tool</th>
                <th scope="col" className={th}>Lender</th>
                <th scope="col" className={th}>Borrower</th>
                <th scope="col" className={th}>Dates</th>
                <th scope="col" className={th}>Status</th>
              </>
            }
          >
            {shown.map((l) => (
              <tr key={l._id}>
                <td className={td}>
                  <div className="flex items-center gap-3">
                    <ToolThumb photoUrl={l.toolPhotoUrl} name={l.toolName} category={l.toolCategory} />
                    <span className="font-semibold">{l.toolName}</span>
                  </div>
                </td>
                <td className={td}>{l.lender.name}</td>
                <td className={td}>{l.borrower.name}</td>
                <td className={`${td} whitespace-nowrap`}>{formatRange(l.startDate, l.endDate)}</td>
                <td className={td}><StatusPill status={l.displayState} /></td>
              </tr>
            ))}
          </DataTable>
          <ul className="space-y-3 lg:hidden">
            {shown.map((l) => (
              <li key={l._id}>
                <Card className="flex items-center gap-3 p-3">
                  <ToolThumb photoUrl={l.toolPhotoUrl} name={l.toolName} category={l.toolCategory} />
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <p className="line-clamp-2 font-semibold">{l.toolName}</p>
                    <p className="truncate text-small text-muted">
                      {l.lender.name} → {l.borrower.name}
                    </p>
                    <p className="text-small text-muted">{formatRange(l.startDate, l.endDate)}</p>
                  </div>
                  <StatusPill status={l.displayState} />
                </Card>
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  );
}

// --- lenders ----------------------------------------------------------------------------------

type Member = { _id: Id<"users">; name: string; email: string; role: "admin" | "user"; isTrustedLender: boolean };

function TrustedSwitch({ u }: { u: Member }) {
  const setTrusted = useMutation(api.admin.setTrustedLender);
  const { busy, error, run } = useAction();
  return (
    <div className="flex flex-col items-end gap-1">
      <button
        type="button"
        role="switch"
        aria-checked={u.isTrustedLender}
        aria-label={`Trusted lender: ${u.name}`}
        disabled={busy}
        onClick={() => void run(() => setTrusted({ userId: u._id, isTrusted: !u.isTrustedLender }))}
        className="flex min-h-11 items-center gap-3 rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:opacity-60"
      >
        <span className="text-small text-muted">Trusted</span>
        <span className={`relative h-6 w-11 rounded-full transition-colors ${u.isTrustedLender ? "bg-accent" : "bg-line-strong"}`}>
          <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white transition-all ${u.isTrustedLender ? "left-[1.375rem]" : "left-0.5"}`} />
        </span>
      </button>
      <InlineError message={error} />
    </div>
  );
}

function LendersTab() {
  const [text, setText] = useState("");
  const deferred = useDeferredValue(text);
  const users = useQuery(api.admin.searchUsers, { query: deferred });
  return (
    <>
      <SearchBox label="Search members by name" value={text} onChange={setText} placeholder="Search members by name" />
      {users === undefined ? (
        <ListSkeleton rows={2} />
      ) : users.length === 0 ? (
        <EmptyState compact icon={<Users className="h-5 w-5" strokeWidth={1.8} />} title="No members found" description="Try a different name." />
      ) : (
        <>
          <DataTable
            label="Members"
            head={
              <>
                <th scope="col" className={th}>Member</th>
                <th scope="col" className={th}>Role</th>
                <th scope="col" className={`${th} text-right`}>Trusted lender</th>
              </>
            }
          >
            {users.map((u) => (
              <tr key={u._id}>
                <td className={td}>
                  <p className="font-semibold">{u.name}</p>
                  <p className="text-[0.8125rem] text-muted">{u.email}</p>
                </td>
                <td className={td}>{u.role === "admin" ? <Badge tone="info">Admin</Badge> : <span className="text-muted">Member</span>}</td>
                <td className={`${td} text-right`}><div className="flex justify-end"><TrustedSwitch u={u} /></div></td>
              </tr>
            ))}
          </DataTable>
          <ul className="space-y-3 lg:hidden">
            {users.map((u) => (
              <li key={u._id}>
                <Card className="flex items-center justify-between gap-3 p-3">
                  <div className="min-w-0">
                    <p className="flex items-center gap-2 font-semibold">
                      <span className="truncate">{u.name}</span>
                      {u.role === "admin" && <Badge tone="info">Admin</Badge>}
                    </p>
                    <p className="truncate text-[0.8125rem] text-muted">{u.email}</p>
                  </div>
                  <TrustedSwitch u={u} />
                </Card>
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  );
}

// --- automation -------------------------------------------------------------------------------

/** An error message clipped to two lines, expandable. */
function ErrorText({ text }: { text: string }) {
  const [open, setOpen] = useState(false);
  const long = text.length > 120;
  return (
    <div className="text-small text-danger-ink">
      <p className={open || !long ? "break-words" : "line-clamp-2 break-words"}>{text}</p>
      {long && (
        <button
          type="button"
          aria-expanded={open}
          onClick={() => setOpen((o) => !o)}
          className="inline-flex min-h-11 items-center font-medium underline underline-offset-2 focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-danger lg:min-h-8"
        >
          {open ? "Show less" : "Show full error"}
        </button>
      )}
    </div>
  );
}

type AutoEvent = {
  eventId: string;
  type: string;
  status: string;
  attempts: number;
  lastError: string | null;
  createdAt: number;
};
type AutoFailure = {
  _id: Id<"automationFailures">;
  executionId: string;
  workflowName: string;
  failedAt: number;
  errorSummary: string;
  lastNodeExecuted: string | null;
};

function EventRow({ e, onReplay }: { e: AutoEvent; onReplay: () => void }) {
  return (
    <Card className="space-y-2 p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <p className="flex flex-wrap items-center gap-2 font-semibold">
            {activityLabel(e.type, "sent").replace(/ delivered$/, "")}
            <Badge tone={e.status === "failed" ? "danger" : "warn"}>{e.status}</Badge>
          </p>
          <p className="text-small text-muted">
            {e.attempts} attempt{e.attempts === 1 ? "" : "s"} · <Rel at={e.createdAt} />
          </p>
        </div>
        {e.status === "failed" && (
          <Button size="sm" variant="secondary" onClick={onReplay}>
            Replay
          </Button>
        )}
      </div>
      {e.lastError && <ErrorText text={e.lastError} />}
    </Card>
  );
}

function FailureRow({ f, onDismiss }: { f: AutoFailure; onDismiss: () => void }) {
  return (
    <Card className="space-y-2 p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <p className="font-semibold">{f.workflowName}</p>
          <p className="text-small text-muted">
            <Rel at={f.failedAt} />
            {f.lastNodeExecuted ? ` · node ${f.lastNodeExecuted}` : ""} · execution {f.executionId}
          </p>
        </div>
        <Button size="sm" variant="secondary" onClick={onDismiss}>
          Dismiss
        </Button>
      </div>
      <ErrorText text={f.errorSummary} />
    </Card>
  );
}

function AutomationTab() {
  const data = useQuery(api.admin.listAutomation);
  const replay = useMutation(api.admin.replayEvent);
  const dismiss = useMutation(api.admin.dismissFailure);
  const [text, setText] = useState("");
  const [replayTarget, setReplayTarget] = useState<AutoEvent | null>(null);
  const [dismissTarget, setDismissTarget] = useState<AutoFailure | null>(null);

  if (data === undefined) return <ListSkeleton />;
  if (data.events.length === 0 && data.failures.length === 0) {
    return (
      <EmptyState
        icon={<CircleCheck className="h-5 w-5" strokeWidth={1.8} />}
        title="All clear"
        description="No failed or pending notification events, and no workflow failures."
      />
    );
  }
  const events = data.events.filter((e) => matches(text, e.type, e.status, e.lastError, activityLabel(e.type, "sent")));
  const failures = data.failures.filter((f) => matches(text, f.workflowName, f.errorSummary, f.executionId, f.lastNodeExecuted));

  return (
    <>
      <SearchBox label="Search automation" value={text} onChange={setText} placeholder="Search events and failures" />
      <div className="space-y-8">
        <section aria-labelledby="auto-events" className="space-y-3">
          <h2 id="auto-events" className="text-h3">
            Notification events <span className="text-muted">({events.length})</span>
          </h2>
          {events.length === 0 ? (
            <p className="flex items-center gap-2 text-small text-muted">
              <Bell className="h-4 w-4" aria-hidden="true" /> No failed or pending events{text ? " match" : ""}.
            </p>
          ) : (
            <ul className="grid gap-3 lg:grid-cols-2">
              {events.map((e) => (
                <li key={e.eventId}>
                  <EventRow e={e} onReplay={() => setReplayTarget(e)} />
                </li>
              ))}
            </ul>
          )}
        </section>
        <section aria-labelledby="auto-failures" className="space-y-3">
          <h2 id="auto-failures" className="text-h3">
            Workflow failures <span className="text-muted">({failures.length})</span>
          </h2>
          {failures.length === 0 ? (
            <p className="text-small text-muted">No open workflow failures{text ? " match" : ""}.</p>
          ) : (
            <ul className="grid gap-3 lg:grid-cols-2">
              {failures.map((f) => (
                <li key={f._id}>
                  <FailureRow f={f} onDismiss={() => setDismissTarget(f)} />
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
      <ConfirmDialog
        open={replayTarget !== null}
        title="Replay this notification?"
        description="It goes back to pending and will be sent again. People may receive a repeat email if the first attempt partly worked."
        confirmLabel="Replay"
        onConfirm={async () => {
          if (replayTarget) await replay({ eventId: replayTarget.eventId });
        }}
        onClose={() => setReplayTarget(null)}
      />
      <ConfirmDialog
        open={dismissTarget !== null}
        title="Dismiss this failure?"
        description="It's removed from this list. The workflow isn't re-run."
        confirmLabel="Dismiss"
        destructive
        onConfirm={async () => {
          if (dismissTarget) await dismiss({ failureId: dismissTarget._id });
        }}
        onClose={() => setDismissTarget(null)}
      />
    </>
  );
}
