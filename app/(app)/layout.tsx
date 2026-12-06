import type { ReactNode } from "react";
import { AppShell } from "@/components/dashboard/AppShell";
import { UserSync, UserSyncProvider } from "@/components/UserSync";

// Everything in this group needs a signed-in, synced user. Real authorization is in Convex.
// The shell sits outside the gate so the header and tab bar stay mounted while the user syncs.
export default function AppLayout({ children }: { children: ReactNode }) {
  return (
    <UserSyncProvider>
      <AppShell>
        <UserSync>{children}</UserSync>
      </AppShell>
    </UserSyncProvider>
  );
}
