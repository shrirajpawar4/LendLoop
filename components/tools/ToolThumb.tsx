import type { Category } from "@/lib/labels";
import { ToolPhoto } from "./ToolPhoto";

/** Small square tool image for list rows (photo, or the category icon tile). */
export function ToolThumb({
  photoUrl,
  name,
  category,
  size = "md",
}: {
  photoUrl: string | null | undefined;
  name: string;
  category: Category | null | undefined;
  size?: "md" | "lg";
}) {
  const dims = size === "lg" ? "h-20 w-20 sm:h-24 sm:w-24" : "h-16 w-16 sm:h-[4.5rem] sm:w-[4.5rem]";
  return (
    <ToolPhoto
      photoUrl={photoUrl}
      name={photoUrl ? name : ""}
      category={category ?? "other"}
      ratio=""
      className={`${dims} shrink-0 rounded-md border border-line`}
    />
  );
}
