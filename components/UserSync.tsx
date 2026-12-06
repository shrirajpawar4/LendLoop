"use client";

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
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

type SyncState = { ready: boolean; failed: boolean; retry: () => void };
const SyncContext = createContext<SyncState>({ ready: false, failed: false, retry: () => {} });

/** True once the signed-in user's row exists, so member queries are safe to run (used by the app shell). */
export function useUserReady() {
  return useContext(SyncContext).ready;
}

/**
 * Calls users.ensureUser once per signed-in user and exposes "ready" through context. It renders no UI,
 * so the app shell (header and tab bar) can stay mounted while the user syncs.
 * "Ready" is keyed by Clerk user id, so it is false again after sign-out or a user switch.
 */
export function UserSyncProvider({ children }: { children: ReactNode }) {
  const { isAuthenticated } = useConvexAuth();
  const { userId } = useAuth();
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

  const state: SyncState = {
    ready: isAuthenticated && !!userId && syncedFor === userId,
    failed: !!userId && failure?.userId === userId,
    retry: () => {
      setFailure(null);
      setAttempt((a) => a + 1);
    },
  };
  // Stash the message for the gate through a second context value.
  return (
    <SyncContext.Provider value={state}>
      <FailureContext.Provider value={failure && failure.userId === userId ? failure.message : null}>
        {children}
      </FailureContext.Provider>
    </SyncContext.Provider>
  );
}

const FailureContext = createContext<string | null>(null);

/**
 * Page-level gate inside the shell: skeleton while loading/syncing, a sign-in prompt for signed-out
 * visitors, error states for session or sync problems, otherwise the page.
 */
export function UserSync({ children }: { children: ReactNode }) {
  const { isLoading, isAuthenticated } = useConvexAuth();
  const { userId, isSignedIn } = useAuth();
  const { signOut } = useClerk();
  const { ready, failed, retry } = useContext(SyncContext);
  const failureMessage = useContext(FailureContext);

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

  if (failed) {
    return (
      <ErrorState
        title="Couldn't set up your account"
        message={failureMessage ?? "Failed to set up your account."}
        action={
          <Button variant="secondary" size="sm" onClick={retry}>
            Try again
          </Button>
        }
      />
    );
  }

  if (!ready) return <PageSkeleton />;
  return <>{children}</>;
}
