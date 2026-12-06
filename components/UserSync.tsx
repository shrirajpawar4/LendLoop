"use client";

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { useAuth, useClerk } from "@clerk/nextjs";
import { useConvexAuth, useMutation } from "convex/react";
import { appConfig } from "@/config/app.config";
import { api } from "@/convex/_generated/api";
import { errorMessage } from "@/lib/errors";
import { buttonClasses, Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { ErrorState } from "@/components/ui/ErrorState";
import { PageSkeleton } from "@/components/ui/Skeleton";

/**
 * Calls users.ensureUser once per signed-in user and renders children only after it completes.
 * "Ready" is keyed by Clerk user id, so it is false again after sign-out or a user switch.
 * Signed-out visitors get a sign-in prompt instead of an endless loading state.
 */
export function UserSync({ children }: { children: ReactNode }) {
  const { isLoading, isAuthenticated } = useConvexAuth();
  const { userId, isSignedIn } = useAuth();
  const { signOut } = useClerk();
  const ensureUser = useMutation(api.users.ensureUser);
  const [syncedFor, setSyncedFor] = useState<string | null>(null);
  const [failure, setFailure] = useState<{ userId: string; message: string } | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!isAuthenticated || !userId) return;
    let cancelled = false;
    ensureUser()
      .then(() => {
        if (!cancelled) setSyncedFor(userId);
      })
      .catch((e: unknown) => {
        if (!cancelled) setFailure({ userId, message: errorMessage(e, "Failed to set up your account.") });
      });
    return () => {
      cancelled = true;
    };
  }, [isAuthenticated, userId, ensureUser, attempt]);

  if (isLoading) return <PageSkeleton />;

  if (isSignedIn && !isAuthenticated) {
    return (
      <ErrorState
        title="Session problem"
        message="We couldn't verify your session with the server."
        action={
          <div className="flex gap-2">
            <Button variant="secondary" size="sm" onClick={() => window.location.reload()}>
              Try again
            </Button>
            <Button variant="secondary" size="sm" onClick={() => void signOut({ redirectUrl: "/" })}>
              Sign out
            </Button>
          </div>
        }
      />
    );
  }

  if (!isAuthenticated || !userId) {
    return (
      <EmptyState
        title="Sign in to continue"
        description="You need a LendLoop account to see this page."
        action={
          <Link href={appConfig.clerk.signInUrl} className={buttonClasses("primary")}>
            Sign in
          </Link>
        }
      />
    );
  }

  if (failure && failure.userId === userId) {
    return (
      <ErrorState
        title="Couldn't set up your account"
        message={failure.message}
        action={
          <Button
            variant="secondary"
            size="sm"
            onClick={() => {
              setFailure(null);
              setAttempt((a) => a + 1);
            }}
          >
            Try again
          </Button>
        }
      />
    );
  }

  if (syncedFor !== userId) return <PageSkeleton />;
  return <>{children}</>;
}
