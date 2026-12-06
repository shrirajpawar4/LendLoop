import Link from "next/link";
import { AvailabilityBadge, Badge, TrustedBadge } from "@/components/ui/Badge";
import { ToolPhoto } from "./ToolPhoto";
import { CATEGORY_LABELS, CONDITION_LABELS, type Category, type Condition } from "@/lib/labels";

type Props = {
  id: string;
  name: string;
  category: Category;
  available: boolean;
  photoUrl?: string | null;
  condition?: Condition;
  owner?: { name: string; isTrustedLender: boolean };
};

export function ToolCard({ id, name, category, available, photoUrl, condition, owner }: Props) {
  return (
    <Link
      href={`/tools/${id}`}
      className="group flex flex-col gap-3 rounded-lg border border-line bg-panel p-5 transition-colors hover:border-line-strong focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
    >
      <ToolPhoto photoUrl={photoUrl} name={name} category={category} className="-mx-5 -mt-5 w-[calc(100%+2.5rem)] rounded-t-lg" />
      <div className="flex items-start justify-between gap-3">
        <h3 className="text-base font-semibold leading-snug group-hover:text-accent-ink">{name}</h3>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Badge>{CATEGORY_LABELS[category]}</Badge>
        {condition && <span className="text-xs text-muted">{CONDITION_LABELS[condition]}</span>}
      </div>
      <div className="mt-auto flex flex-wrap items-center justify-between gap-2 pt-1">
        <AvailabilityBadge available={available} />
        {owner && (
          <span className="flex items-center gap-2 text-xs text-muted">
            {owner.name}
            {owner.isTrustedLender && <TrustedBadge />}
          </span>
        )}
      </div>
    </Link>
  );
}

export function ToolGridSkeleton() {
  return (
    <div role="status" aria-label="Loading tools" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {Array.from({ length: 6 }, (_, i) => (
        <div key={i} className="h-64 animate-pulse rounded-lg bg-line/70 motion-reduce:animate-none" />
      ))}
    </div>
  );
}
