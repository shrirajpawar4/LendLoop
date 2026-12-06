"use client";

import { useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Field, Input } from "@/components/ui/Field";
import { InlineError } from "@/components/ui/ErrorState";
import { PageHeader } from "@/components/ui/PageHeader";
import { Skeleton } from "@/components/ui/Skeleton";
import { useAction } from "@/lib/useAction";
import { LIMITS } from "@/lib/labels";

export function ProfileForm() {
  const me = useQuery(api.users.me);
  if (me === undefined || me === null) {
    return (
      <div role="status" aria-label="Loading profile" className="max-w-lg space-y-4">
        <Skeleton className="h-9 w-40" />
        <Skeleton className="h-48 w-full" />
      </div>
    );
  }
  return <Form initialName={me.name} email={me.email} />;
}

function Form({ initialName, email }: { initialName: string; email: string }) {
  const update = useMutation(api.users.updateProfile);
  const [name, setName] = useState(initialName);
  const [saved, setSaved] = useState(false);
  const { busy, error, run } = useAction();

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setSaved(false);
    if (await run(() => update({ name }))) setSaved(true);
  }

  return (
    <div className="max-w-lg">
      <PageHeader title="Your profile" description="This is how neighbors see you on tools and requests." />
      <Card>
        <form onSubmit={submit} className="space-y-5">
          <Field label="Display name" hint={`${LIMITS.displayNameMin} to ${LIMITS.displayNameMax} characters. Not your email.`}>
            {(props) => (
              <Input
                {...props}
                value={name}
                maxLength={LIMITS.displayNameMax}
                autoComplete="name"
                onChange={(e) => {
                  setName(e.target.value);
                  setSaved(false);
                }}
              />
            )}
          </Field>
          <p className="text-small text-muted">
            Signed in as <span className="font-medium text-ink">{email}</span>. Only you can see this.
          </p>
          <InlineError message={error} />
          {saved && (
            <p role="status" className="rounded-md bg-accent-soft px-3 py-2 text-small text-accent-ink">
              Saved. Neighbors will see your new name.
            </p>
          )}
          <Button type="submit" loading={busy} disabled={name.trim() === initialName && !saved}>
            Save name
          </Button>
        </form>
      </Card>
    </div>
  );
}
