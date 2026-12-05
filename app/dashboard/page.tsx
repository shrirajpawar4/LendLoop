"use client";

import { Authenticated, AuthLoading, useQuery } from "convex/react";
import { UserButton } from "@clerk/nextjs";
import { api } from "@/convex/_generated/api";
import { UserSync } from "@/components/UserSync";

function Me() {
  const me = useQuery(api.users.me);
  if (me === undefined) return <p className="text-stone-500">Loading...</p>;
  if (me === null) return <p>No profile found.</p>;
  return (
    <p>
      Signed in as <strong>{me.name}</strong> - role: <strong>{me.role}</strong>
    </p>
  );
}

export default function DashboardPage() {
  return (
    <main className="mx-auto max-w-2xl space-y-4 p-8">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold">Dashboard</h1>
        <UserButton />
      </div>
      <AuthLoading>
        <p className="text-stone-500">Authenticating...</p>
      </AuthLoading>
      <Authenticated>
        <UserSync>
          <Me />
        </UserSync>
      </Authenticated>
    </main>
  );
}
