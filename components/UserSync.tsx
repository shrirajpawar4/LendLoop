"use client";

import { useEffect, useState, type ReactNode } from "react";
import { useConvexAuth, useMutation } from "convex/react";
import { api } from "@/convex/_generated/api";

/** Calls users.ensureUser once after sign-in; renders children only after it completes. */
export function UserSync({ children }: { children: ReactNode }) {
  const { isAuthenticated } = useConvexAuth();
  const ensureUser = useMutation(api.users.ensureUser);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isAuthenticated) return;
    let cancelled = false;
    ensureUser()
      .then(() => {
        if (!cancelled) setReady(true);
      })
      .catch((e: unknown) => {
        if (!cancelled) setError(e instanceof Error ? e.message : "Failed to sync user");
      });
    return () => {
      cancelled = true;
    };
  }, [isAuthenticated, ensureUser]);

  if (error) return <p role="alert" className="p-8 text-red-700">{error}</p>;
  if (!ready) return <p className="p-8 text-stone-500">Loading...</p>;
  return <>{children}</>;
}
