"use client";

import { useEffect, useId, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useMutation, useQuery } from "convex/react";
import { CalendarCheck, TriangleAlert } from "lucide-react";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { Button } from "@/components/ui/Button";
import { Field, Textarea } from "@/components/ui/Field";
import { RangeCalendar } from "@/components/ui/RangeCalendar";
import { Skeleton } from "@/components/ui/Skeleton";
import { conflictingRanges, nextFreeStart } from "@/lib/calendar";
import { addDays, daysBetween, formatDate, formatDays, formatRange, todayYmd } from "@/lib/dates";
import { LIMITS } from "@/lib/labels";
import { useAction } from "@/lib/useAction";

/** Plain-language summary of the picked dates. */
function summary(start: string, end: string): string {
  if (!start) return "Choose the day you'll pick it up.";
  if (!end) return `Pick up ${formatDate(start)}. Now choose your return-by day.`;
  return `Pick up ${formatDate(start)} · return by ${formatDate(end)} · ${formatDays(daysBetween(start, end))}`;
}

/**
 * Request form: range calendar (booked days unavailable) + optional message. The calendar and the
 * "next free window" suggestion are display aids; Convex re-checks every date and overlap rule.
 */
export function RequestForm({ toolId }: { toolId: Id<"tools"> }) {
  const router = useRouter();
  const create = useMutation(api.requests.create);
  const booked = useQuery(api.tools.bookedRanges, { toolId });
  const [start, setStart] = useState("");
  const [end, setEnd] = useState("");
  const [message, setMessage] = useState("");
  const [dateError, setDateError] = useState<string | null>(null);
  const { busy, error, code, run, clearError } = useAction();
  const [today] = useState(todayYmd);
  const alertRef = useRef<HTMLDivElement>(null);
  const summaryId = useId();
  const errorId = useId();

  const days = start && end ? daysBetween(start, end) : 0;
  // Display only: flag any booking that overlaps the picked dates (also when it appeared after they were picked).
  const conflicts = booked && start && end ? conflictingRanges(start, end, booked) : [];
  const suggestion =
    booked && start && end && code === "CONFLICT" ? nextFreeStart(booked, start, days, today) : null;
  const suggestionEnd = suggestion ? addDays(suggestion, days) : null;

  // Move focus to the error so keyboard and screen-reader users land on it.
  useEffect(() => {
    if (error || dateError) {
      alertRef.current?.focus();
      alertRef.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
    }
  }, [error, dateError]);

  function change(s: string, e: string) {
    setStart(s);
    setEnd(e);
    setDateError(null);
    clearError();
  }

  const shownError = dateError ?? error;

  return (
    <form
      className="space-y-4"
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        if (!start || !end) {
          setDateError(!start ? "Choose a pick-up day on the calendar." : "Choose a return-by day on the calendar.");
          return;
        }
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
      {booked === undefined ? (
        <Skeleton className="h-80 w-full" />
      ) : (
        <RangeCalendar
          start={start}
          end={end}
          onChange={(sel) => change(sel.start, sel.end)}
          booked={booked}
          today={today}
          maxDays={LIMITS.maxRangeDays}
          conflict={conflicts}
          invalid={Boolean(dateError) || code === "CONFLICT"}
          describedBy={`${summaryId}${shownError ? ` ${errorId}` : ""}`}
        />
      )}

      <div
        id={summaryId}
        role="status"
        aria-live="polite"
        className="flex items-start gap-2 rounded-md bg-sunken px-3 py-2.5 text-small font-medium"
      >
        <CalendarCheck className="mt-0.5 h-4 w-4 shrink-0 text-accent-ink" aria-hidden="true" />
        <span>{summary(start, end)}</span>
      </div>
      {(start || end) && (
        <button
          type="button"
          onClick={() => change("", "")}
          className="-mt-2 inline-flex min-h-11 items-center text-small font-medium text-accent-ink underline underline-offset-2 hover:text-accent focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-accent"
        >
          Clear dates
        </button>
      )}
      <p className="text-[0.8125rem] text-muted">
        The return-by day is when you hand it back, so the next borrower can pick it up that same day. Up to{" "}
        {LIMITS.maxRangeDays} days.
      </p>

      <Field label="Message (optional)" counter={`${message.length}/${LIMITS.messageMax}`}>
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

      {shownError && (
        <div
          ref={alertRef}
          id={errorId}
          role="alert"
          tabIndex={-1}
          className="space-y-3 rounded-md border border-danger/30 bg-danger-soft px-3.5 py-3 text-small text-danger-ink outline-none focus-visible:ring-2 focus-visible:ring-danger"
        >
          <p className="flex items-start gap-2 font-medium">
            <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{shownError}</span>
          </p>
          {code === "CONFLICT" && conflicts.length > 0 && (
            <p>
              {conflicts.length === 1 ? "It is booked" : "They are booked"}:{" "}
              {conflicts.map((r) => formatRange(r.startDate, r.endDate)).join(", ")} (highlighted on the calendar).
            </p>
          )}
          {code === "CONFLICT" && suggestion && suggestionEnd && (
            <div className="space-y-2">
              <p>
                The next free {formatDays(days)} start {formatDate(suggestion)}.
              </p>
              <Button
                size="sm"
                variant="secondary"
                className="border-danger/40"
                onClick={() => change(suggestion, suggestionEnd)}
              >
                Use {formatRange(suggestion, suggestionEnd)}
              </Button>
            </div>
          )}
        </div>
      )}

      <Button type="submit" size="lg" loading={busy} className="w-full">
        Send request
      </Button>
    </form>
  );
}
