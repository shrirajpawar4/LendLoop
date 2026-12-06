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
 * line, and a footer with availability and the owner on separate lines.
 */
export function ToolCard({ id, ...rest }: Props) {
  return (
    <Link
      href={`/tools/${id}`}
      className="group flex h-full flex-col overflow-hidden rounded-lg border border-line bg-panel shadow-xs transition-shadow hover:border-line-strong hover:shadow-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
    >
      <ToolCardBody {...rest} />
    </Link>
  );
}

/** Non-interactive card, used for the live preview in the listing form. */
export function ToolCardPreview(props: Omit<Props, "id">) {
  return (
    <div
      aria-hidden="true"
      className="flex h-full flex-col overflow-hidden rounded-lg border border-line bg-panel shadow-xs"
    >
      <ToolCardBody {...props} />
    </div>
  );
}

function ToolCardBody({ name, category, available, photoUrl, condition, owner, isMine }: Omit<Props, "id">) {
  return (
    <>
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
        {/* Availability and owner each get their own line, so a name is never squeezed by the pill. */}
        <div className="mt-auto space-y-1.5 pt-2">
          <AvailabilityBadge available={available} />
          {owner && !isMine && (
            <p className="flex min-h-5 items-center gap-1 text-[0.8125rem] text-muted">
              <span className="truncate">{owner.isYou ? "You" : owner.name}</span>
              {owner.isTrustedLender && <TrustedBadge compact />}
            </p>
          )}
        </div>
      </div>
    </>
  );
}
