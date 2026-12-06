import type { ReactNode } from "react";
import Link from "next/link";
import { ArrowLeft, BadgeCheck, Bell, EyeOff } from "lucide-react";
import { Wordmark } from "@/components/ui/Wordmark";

/** Shared frame for the Clerk sign-in/up pages: wordmark, back link, centred card, reassurance on wide screens. */
export function AuthShell({ title, subtitle, children }: { title: string; subtitle: string; children: ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col">
      <header className="border-b border-line">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between px-4 sm:px-6">
          <Wordmark />
          <Link
            href="/#tools"
            className="inline-flex min-h-11 items-center gap-1.5 text-small font-medium text-muted hover:text-ink"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Back to the catalogue
          </Link>
        </div>
      </header>
      <main className="mx-auto grid w-full max-w-6xl flex-1 items-center gap-10 px-4 py-10 sm:px-6 lg:grid-cols-2 lg:py-16">
        <div className="hidden lg:block">
          <h1 className="max-w-md text-h1 lg:text-[2.5rem] lg:leading-[1.1]">{title}</h1>
          <p className="mt-4 max-w-md text-body text-muted">{subtitle}</p>
          <ul className="mt-8 max-w-md space-y-4 text-small text-muted">
            <li className="flex gap-3">
              <BadgeCheck className="mt-0.5 h-5 w-5 shrink-0 text-accent" aria-hidden="true" />
              Lend and borrow with neighbors who have earned a Trusted Lender badge.
            </li>
            <li className="flex gap-3">
              <Bell className="mt-0.5 h-5 w-5 shrink-0 text-accent" aria-hidden="true" />
              Get an email when someone asks for your tool, and a nudge when a return is late.
            </li>
            <li className="flex gap-3">
              <EyeOff className="mt-0.5 h-5 w-5 shrink-0 text-accent" aria-hidden="true" />
              Your email is never shown to other members.
            </li>
          </ul>
        </div>
        <div className="flex flex-col items-center">
          <h1 className="mb-1 text-center text-h1 lg:hidden">{title}</h1>
          <p className="mb-6 text-center text-small text-muted lg:hidden">{subtitle}</p>
          {children}
        </div>
      </main>
    </div>
  );
}
