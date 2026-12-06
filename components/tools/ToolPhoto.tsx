import type { Category } from "@/lib/labels";
import { CATEGORY_LABELS } from "@/lib/labels";

/** Fixed-aspect tool photo, or an accent-tinted category tile when there is no photo. */
export function ToolPhoto({
  photoUrl,
  name,
  category,
  className = "",
}: {
  photoUrl: string | null | undefined;
  name: string;
  category: Category;
  className?: string;
}) {
  const box = `aspect-[4/3] w-full overflow-hidden ${className}`;
  if (photoUrl) {
    return (
      // eslint-disable-next-line @next/next/no-img-element -- Convex storage URL; unoptimized by design
      <img src={photoUrl} alt={name} loading="lazy" className={`${box} object-cover`} />
    );
  }
  return (
    <div
      role="img"
      aria-label={`${CATEGORY_LABELS[category]} (no photo)`}
      className={`${box} flex items-center justify-center bg-accent-soft text-accent-ink`}
    >
      <svg
        viewBox="0 0 24 24"
        className="h-10 w-10"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="M14.7 6.3a4 4 0 0 0-5.4 5.4L3 18l3 3 6.3-6.3a4 4 0 0 0 5.4-5.4l-2.6 2.6-2.4-.6-.6-2.4z" />
      </svg>
    </div>
  );
}
