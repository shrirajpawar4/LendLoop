import type { ReactNode } from "react";
import { STATUS_LABELS, type Status } from "@/lib/labels";

export type Tone = "neutral" | "accent" | "warn" | "danger" | "info";

const tones: Record<Tone, string> = {
  neutral: "bg-line/70 text-muted",
  accent: "bg-accent-soft text-accent-ink",
  warn: "bg-warn-soft text-warn-ink",
  danger: "bg-danger-soft text-danger-ink",
  info: "bg-info-soft text-info-ink",
};

export function Badge({ tone = "neutral", children }: { tone?: Tone; children: ReactNode }) {
  return (
    <span
      className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium ${tones[tone]}`}
    >
      {children}
    </span>
  );
}

const statusTone: Record<Status, Tone> = {
  pending: "warn",
  approved: "accent",
  declined: "danger",
  cancelled: "neutral",
  upcoming: "info",
  in_progress: "accent",
  overdue: "danger",
  returned: "neutral",
};

export function StatusPill({ status }: { status: Status }) {
  return <Badge tone={statusTone[status]}>{STATUS_LABELS[status]}</Badge>;
}

export function AvailabilityBadge({ available }: { available: boolean }) {
  return available ? (
    <Badge tone="accent">
      <span className="h-1.5 w-1.5 rounded-full bg-accent" aria-hidden="true" />
      Available now
    </Badge>
  ) : (
    <Badge tone="warn">
      <span className="h-1.5 w-1.5 rounded-full bg-warn-ink" aria-hidden="true" />
      On loan
    </Badge>
  );
}

export function TrustedBadge() {
  return (
    <Badge tone="accent">
      <svg viewBox="0 0 16 16" className="h-3 w-3" fill="none" aria-hidden="true">
        <path d="M3 8.5l3.2 3L13 4.5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      Trusted Lender
    </Badge>
  );
}
