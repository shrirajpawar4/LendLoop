import { Suspense } from "react";
import { Show, SignInButton, SignUpButton } from "@clerk/nextjs";
import Link from "next/link";
import { BadgeCheck, Bell, CalendarCheck, EyeOff, PackageCheck, Wrench } from "lucide-react";
import { PublicHeader } from "@/components/dashboard/PublicHeader";
import { HeroCollage } from "@/components/landing/HeroCollage";
import { PublicToolGrid } from "@/components/tools/PublicToolGrid";
import { Button, buttonClasses } from "@/components/ui/Button";
import { ToolGridSkeleton } from "@/components/ui/Skeleton";
import { Wordmark } from "@/components/ui/Wordmark";

const STEPS = [
  { Icon: Wrench, title: "List", text: "Snap a photo of a tool you rarely use and put it on the shelf." },
  { Icon: CalendarCheck, title: "Request", text: "Neighbors pick the dates they need it. You say yes or no." },
  { Icon: PackageCheck, title: "Borrow & return", text: "Pick it up, use it, hand it back by the return date." },
];

const TRUST = [
  { Icon: BadgeCheck, title: "Trusted lenders", text: "Reliable neighbors earn a badge, so you know who to count on." },
  { Icon: Bell, title: "Friendly reminders", text: "Email nudges for new requests and returns that are running late." },
  { Icon: EyeOff, title: "Private by default", text: "Owner names and details stay hidden until you sign in." },
];

export default function Home() {
  return (
    <>
      <PublicHeader />
      <main>
        <section className="mx-auto grid max-w-6xl items-center gap-10 px-4 pb-12 pt-10 sm:px-6 sm:pt-14 lg:grid-cols-[1.05fr_1fr] lg:gap-14 lg:pb-16 lg:pt-20">
          <div>
            <p className="mb-3 text-small font-semibold uppercase tracking-wider text-accent-ink">
              Your neighborhood tool library
            </p>
            <h1 className="max-w-xl text-display">Borrow what you need. Lend what you don&apos;t.</h1>
            <p className="mt-4 max-w-lg text-body text-muted sm:text-lg">
              Find a drill, a tent or a ladder from someone down the street, and share your own when it&apos;s
              sitting idle.
            </p>
            <div className="mt-7 flex flex-col gap-3 sm:flex-row sm:flex-wrap">
              <Show when="signed-out">
                <SignInButton mode="redirect">
                  <Button size="lg" className="max-sm:w-full">Sign in to lend or borrow</Button>
                </SignInButton>
              </Show>
              <Show when="signed-in">
                <Link href="/tools/new" className={`${buttonClasses("primary", "lg")} max-sm:w-full`}>
                  List a tool
                </Link>
              </Show>
              <a href="#tools" className={`${buttonClasses("secondary", "lg")} max-sm:w-full`}>
                Browse what&apos;s available
              </a>
            </div>
            <Show when="signed-out">
              <p className="mt-4 text-small text-muted">
                New here?{" "}
                <SignUpButton mode="redirect">
                  <button type="button" className="inline-flex min-h-11 items-center font-semibold text-accent-ink underline underline-offset-4 hover:text-accent lg:min-h-0">
                    Join your neighborhood
                  </button>
                </SignUpButton>
              </p>
            </Show>
          </div>
          <HeroCollage />
        </section>

        <section aria-labelledby="how" className="border-y border-line bg-sunken/60">
          <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
            <h2 id="how" className="text-h2">How it works</h2>
            <ol className="mt-6 grid gap-4 md:grid-cols-3">
              {STEPS.map(({ Icon, title, text }, i) => (
                <li key={title} className="flex gap-4 rounded-lg border border-line bg-panel p-5 shadow-xs">
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-accent-soft text-accent-ink">
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <div>
                    <h3 className="text-h3">
                      <span className="text-muted">{i + 1}. </span>
                      {title}
                    </h3>
                    <p className="mt-1 text-small text-muted">{text}</p>
                  </div>
                </li>
              ))}
            </ol>
            <ul className="mt-8 grid gap-x-8 gap-y-5 md:grid-cols-3" aria-label="Why neighbors trust LendLoop">
              {TRUST.map(({ Icon, title, text }) => (
                <li key={title} className="flex gap-3">
                  <Icon className="mt-0.5 h-5 w-5 shrink-0 text-accent" aria-hidden="true" />
                  <p className="text-small text-muted">
                    <span className="font-semibold text-ink">{title}. </span>
                    {text}
                  </p>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section id="tools" className="mx-auto max-w-6xl scroll-mt-16 px-4 pb-16 pt-12 sm:px-6">
          <h2 className="mb-4 text-h2">On the shelf</h2>
          <Suspense fallback={<ToolGridSkeleton />}>
            <PublicToolGrid />
          </Suspense>
        </section>
      </main>
      <footer className="border-t border-line">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-6 text-small text-muted sm:px-6">
          <Wordmark />
          <p>Borrow what you need. Lend what you don&apos;t.</p>
        </div>
      </footer>
    </>
  );
}
