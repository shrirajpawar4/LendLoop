import type { ReactNode } from "react";
import { AppShell } from "@/components/dashboard/AppShell";
import { UserSync } from "@/components/UserSync";

// Everything in this group needs a signed-in, synced user. Real authorization is in Convex.
export default function AppLayout({ children }: { children: ReactNode }) {
  return (
    <UserSync>
      <AppShell>{children}</AppShell>
    </UserSync>
  );
}
