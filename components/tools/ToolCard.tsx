import Link from "next/link";
import { AvailabilityBadge, TrustedBadge } from "@/components/ui/Badge";
import { ToolPhoto } from "./ToolPhoto";
import { CATEGORY_LABELS, CONDITION_LABELS, type Category, type Condition } from "@/lib/labels";

type Props = {
  id: string;
  name: string;
  category: Category;
  available: boolean;
  photoUrl?: string | null;
  condition?: Condition;
  owner?: { name: string; isTrustedLender: boolean; isYou?: boolean };
  isMine?: boolean;
};

/**
 * Compact catalogue card. Fixed structure so cards in a row match: 4:3 image, two-line name, one meta
 * line, and a fixed-height footer (availability + owner).
 */
export function ToolCard({ id, name, category, available, photoUrl, condition, owner, isMine }: Props) {
  return (
    <Link
      href={`/tools/${id}`}
      className="group flex h-full flex-col overflow-hidden rounded-lg border border-line bg-panel shadow-xs transition-shadow hover:border-line-strong hover:shadow-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
    >
      <div className="relative">
        <ToolPhoto photoUrl={photoUrl} name={name} category={category} />
        {isMine && (
          <span className="absolute left-2 top-2 rounded-full bg-ink px-2.5 py-0.5 text-[0.75rem] font-semibold leading-5 text-white shadow-sm">
            Yours
          </span>
        )}
      </div>
      <div className="flex flex-1 flex-col gap-1 p-3 sm:p-4">
        <h3 className="line-clamp-2 min-h-[2.7em] font-sans text-[0.9375rem] font-semibold leading-snug group-hover:text-accent-ink">
          {name}
        </h3>
        <p className="truncate text-[0.8125rem] text-muted">
          {CATEGORY_LABELS[category]}
          {condition ? ` · ${CONDITION_LABELS[condition]}` : ""}
        </p>
        <div className="mt-auto flex h-8 items-center justify-between gap-2 pt-2">
          <AvailabilityBadge available={available} />
          {owner && !isMine && (
            <span className="flex min-w-0 items-center gap-1 text-[0.8125rem] text-muted">
              <span className="truncate">{owner.isYou ? "You" : owner.name}</span>
              {owner.isTrustedLender && <TrustedBadge compact />}
            </span>
          )}
        </div>
      </div>
    </Link>
  );
}
