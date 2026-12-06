"use client";

import { useState } from "react";
import { errorCode, errorMessage } from "@/lib/errors";

/** Runs an async action, tracking busy state, a friendly error message and the error code. */
export function useAction() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [code, setCode] = useState<string | null>(null);

  async function run(fn: () => Promise<unknown>): Promise<boolean> {
    setBusy(true);
    setError(null);
    setCode(null);
    try {
      await fn();
      return true;
    } catch (e) {
      setError(errorMessage(e));
      setCode(errorCode(e));
      return false;
    } finally {
      setBusy(false);
    }
  }

  return {
    busy,
    error,
    code,
    run,
    clearError: () => {
      setError(null);
      setCode(null);
    },
  };
}
