import { Suspense } from "react";
import { Show, SignUpButton } from "@clerk/nextjs";
import Link from "next/link";
import { PublicHeader } from "@/components/dashboard/PublicHeader";
import { PublicToolGrid } from "@/components/tools/PublicToolGrid";
import { ToolGridSkeleton } from "@/components/tools/ToolCard";
import { Button, buttonClasses } from "@/components/ui/Button";

export default function Home() {
  return (
    <>
      <PublicHeader />
      <main>
        <section className="mx-auto max-w-6xl px-4 pb-10 pt-14 sm:px-6 sm:pt-20">
          <h1 className="max-w-2xl text-4xl font-semibold tracking-tight sm:text-5xl">
            Borrow what you need. Lend what you don&apos;t.
          </h1>
          <p className="mt-4 max-w-xl text-lg text-muted">
            LendLoop is a neighborhood tool library. Find a drill, a tent or a ladder from someone down the
            street, and share your own when it&apos;s sitting idle.
          </p>
          <div className="mt-7 flex flex-wrap gap-3">
            <Show when="signed-out">
              <SignUpButton mode="redirect">
                <Button>Join your neighborhood</Button>
              </SignUpButton>
            </Show>
            <Show when="signed-in">
              <Link href="/tools/new" className={buttonClasses("primary")}>
                List a tool
              </Link>
            </Show>
            <a href="#tools" className={buttonClasses("secondary")}>
              See what&apos;s available
            </a>
          </div>
        </section>
        <section id="tools" className="mx-auto max-w-6xl scroll-mt-6 px-4 pb-20 sm:px-6">
          <h2 className="mb-4 text-xl font-semibold">On the shelf</h2>
          <Suspense fallback={<ToolGridSkeleton />}>
            <PublicToolGrid />
          </Suspense>
        </section>
      </main>
    </>
  );
}
