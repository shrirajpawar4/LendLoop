import Link from "next/link";
import { ArrowLeft } from "lucide-react";

/** One back pattern everywhere: arrow + the parent page's name, linking to a fixed parent route. */
export function BackLink({ href, children }: { href: string; children: string }) {
  return (
    <Link
      href={href}
      className="-ml-2 inline-flex min-h-11 items-center gap-1.5 rounded-md px-2 text-small font-medium text-muted hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-accent"
    >
      <ArrowLeft className="h-4 w-4" aria-hidden="true" />
      {children}
    </Link>
  );
}
