import type { Category } from "@/lib/labels";
import { CATEGORY_LABELS } from "@/lib/labels";
import { CATEGORY_TINTS, CategoryIcon } from "./CategoryIcon";

/** Fixed-aspect tool photo, or a soft category-tinted icon tile when there is no photo. */
export function ToolPhoto({
  photoUrl,
  name,
  category,
  className = "",
  ratio = "aspect-[4/3]",
  eager = false,
}: {
  photoUrl: string | null | undefined;
  name: string;
  category: Category;
  className?: string;
  /** Tailwind aspect class. */
  ratio?: string;
  /** Above-the-fold image: load immediately. */
  eager?: boolean;
}) {
  // The wrapper owns the aspect ratio and width (a plain div, so it fills its container, or stretches in a flex
  // column even with negative margins). The image fills the wrapper, so no strip can show on any side.
  const box = `${ratio} overflow-hidden ${className}`;
  if (photoUrl) {
    return (
      // bg-line is the placeholder colour while the image loads.
      <div className={`${box} bg-line`}>
        {/* eslint-disable-next-line @next/next/no-img-element -- Convex storage URL; unoptimized by design */}
        <img src={photoUrl} alt={name} loading={eager ? "eager" : "lazy"} decoding="async" className="h-full w-full object-cover" />
      </div>
    );
  }
  return (
    <div
      role="img"
      aria-label={`${CATEGORY_LABELS[category]} (no photo)`}
      className={`${box} flex items-center justify-center ${CATEGORY_TINTS[category]}`}
    >
      <CategoryIcon category={category} className="h-9 w-9 opacity-80 sm:h-11 sm:w-11" />
    </div>
  );
}
