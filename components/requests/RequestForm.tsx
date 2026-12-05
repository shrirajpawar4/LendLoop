"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useMutation } from "convex/react";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { Button } from "@/components/ui/Button";
import { Field, Input, Textarea } from "@/components/ui/Field";
import { InlineError } from "@/components/ui/ErrorState";
import { addDays, todayYmd } from "@/lib/dates";
import { LIMITS } from "@/lib/labels";
import { useAction } from "@/lib/useAction";

/** Date-range request form. Native date inputs only constrain the picker; Convex validates. */
export function RequestForm({ toolId }: { toolId: Id<"tools"> }) {
  const router = useRouter();
  const create = useMutation(api.requests.create);
  const [start, setStart] = useState("");
  const [end, setEnd] = useState("");
  const [message, setMessage] = useState("");
  const { busy, error, run } = useAction();

  const today = todayYmd();
  const endMin = addDays(start || today, 1);
  const endMax = start ? addDays(start, LIMITS.maxRangeDays) : undefined;

  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        void run(async () => {
          await create({
            toolId,
            startDate: start,
            endDate: end,
            ...(message.trim() ? { message } : {}),
          });
          router.push("/my-requests");
        });
      }}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Pick up on">
          {(p) => (
            <Input {...p} type="date" required min={today} value={start} onChange={(e) => setStart(e.target.value)} />
          )}
        </Field>
        <Field label="Return by">
          {(p) => (
            <Input
              {...p}
              type="date"
              required
              min={endMin}
              max={endMax}
              value={end}
              onChange={(e) => setEnd(e.target.value)}
            />
          )}
        </Field>
      </div>
      <p className="text-xs text-muted">
        The end date is exclusive: it is the day you hand the tool back, so another borrower can pick it
        up that same day. Requests can span up to {LIMITS.maxRangeDays} days.
      </p>
      <Field label="Message (optional)" hint={`${message.length}/${LIMITS.messageMax}`}>
        {(p) => (
          <Textarea
            {...p}
            rows={3}
            maxLength={LIMITS.messageMax}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            placeholder="Say hi and mention what you'll use it for."
          />
        )}
      </Field>
      <InlineError message={error} />
      <Button type="submit" loading={busy} className="w-full">
        Send request
      </Button>
    </form>
  );
}
