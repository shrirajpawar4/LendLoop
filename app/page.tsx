import Link from "next/link";
import { Show, SignInButton } from "@clerk/nextjs";

export default function Home() {
  return (
    <main className="mx-auto flex min-h-screen max-w-2xl flex-col items-start justify-center gap-6 p-8">
      <h1 className="text-4xl font-semibold">LendLoop</h1>
      <p className="text-stone-600">Borrow what you need. Lend what you don&apos;t.</p>
      <Show when="signed-out">
        <SignInButton mode="redirect">
          <button className="rounded-md bg-accent px-4 py-2 text-accent-fg">Sign in</button>
        </SignInButton>
      </Show>
      <Show when="signed-in">
        <Link href="/dashboard" className="rounded-md bg-accent px-4 py-2 text-accent-fg">
          Go to dashboard
        </Link>
      </Show>
    </main>
  );
}
