import type { ReactNode } from "react";
import { BadgeCheck } from "lucide-react";
import { STATUS_LABELS, type Status } from "@/lib/labels";

export type Tone = "neutral" | "accent" | "warn" | "danger" | "info" | "plum";

const tones: Record<Tone, string> = {
  neutral: "bg-sunken text-muted ring-1 ring-inset ring-line",
  accent: "bg-accent-soft text-accent-ink",
  warn: "bg-clay-soft text-clay-ink",
  danger: "bg-danger-soft text-danger-ink",
  info: "bg-info-soft text-info-ink",
  plum: "bg-plum-soft text-plum-ink",
};

export function Badge({ tone = "neutral", children }: { tone?: Tone; children: ReactNode }) {
  return (
    <span
      className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[0.8125rem] font-medium leading-5 ${tones[tone]}`}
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
  in_progress: "plum",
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
      <span className="h-1.5 w-1.5 rounded-full bg-clay" aria-hidden="true" />
      On loan
    </Badge>
  );
}

export function TrustedBadge({ compact }: { compact?: boolean }) {
  if (compact) {
    return (
      <span title="Trusted Lender" className="inline-flex shrink-0 text-accent">
        <BadgeCheck className="h-4 w-4" aria-hidden="true" />
        <span className="sr-only">Trusted Lender</span>
      </span>
    );
  }
  return (
    <Badge tone="accent">
      <BadgeCheck className="h-3.5 w-3.5" aria-hidden="true" />
      Trusted Lender
    </Badge>
  );
}
