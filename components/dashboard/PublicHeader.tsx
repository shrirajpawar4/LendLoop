import Link from "next/link";
import { Show, SignInButton, SignUpButton } from "@clerk/nextjs";
import { Button, buttonClasses } from "@/components/ui/Button";
import { Wordmark } from "@/components/ui/Wordmark";

export function PublicHeader() {
  return (
    <header className="border-b border-line">
      <div className="mx-auto flex h-14 max-w-6xl items-center justify-between px-4 sm:px-6">
        <Wordmark />
        <div className="flex items-center gap-2">
          <Show when="signed-out">
            <SignInButton mode="redirect">
              <Button variant="ghost">Sign in</Button>
            </SignInButton>
            <SignUpButton mode="redirect">
              <Button>Join</Button>
            </SignUpButton>
          </Show>
          <Show when="signed-in">
            <Link href="/dashboard" className={buttonClasses("primary")}>
              Go to dashboard
            </Link>
          </Show>
        </div>
      </div>
    </header>
  );
}
