"use client";

import { useEffect, useId, useRef, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import {
  addMonths,
  dayInfo,
  monthGrid,
  monthLabel,
  pickDay,
  shiftMonth,
  type CalendarRules,
  type Range,
  type Selection,
} from "@/lib/calendar";
import { addDays } from "@/lib/dates";

const WEEKDAYS = [
  ["Su", "Sunday"],
  ["Mo", "Monday"],
  ["Tu", "Tuesday"],
  ["We", "Wednesday"],
  ["Th", "Thursday"],
  ["Fr", "Friday"],
  ["Sa", "Saturday"],
] as const;

function longDate(ymd: string) {
  const [y, m, d] = ymd.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
    timeZone: "UTC",
  });
}

type Props = {
  start: string;
  end: string;
  onChange: (sel: Selection) => void;
  booked: readonly Range[];
  today: string;
  maxDays: number;
  /** Booked ranges to flag as the cause of a CONFLICT error. */
  conflict?: readonly Range[];
  invalid?: boolean;
  describedBy?: string;
};

/**
 * Hand-built range calendar, an ARIA grid (one month at a time).
 * Keys: arrows move by day/week, Home/End jump to the start/end of the week, PageUp/PageDown change month,
 * Enter/Space select. Booked and past days stay focusable but are aria-disabled and announced as such.
 * First activation sets the pick-up day, the second sets the return-by day (exclusive end).
 */
export function RangeCalendar({ start, end, onChange, booked, today, maxDays, conflict = [], invalid, describedBy }: Props) {
  const [focus, setFocus] = useState(start || today);
  const [month, setMonth] = useState(addMonths(start || today, 0));
  const gridRef = useRef<HTMLDivElement>(null);
  const moveFocus = useRef(false);
  const labelId = useId();
  const hintId = useId();

  const sel: Selection = { start, end };
  const rules: CalendarRules = { booked, today, maxDays };
  const weeks = monthGrid(month);
  const pickingEnd = start !== "" && end === "";

  useEffect(() => {
    if (!moveFocus.current) return;
    moveFocus.current = false;
    gridRef.current?.querySelector<HTMLElement>(`[data-ymd="${focus}"]`)?.focus();
  }, [focus, month]);

  function goTo(ymd: string) {
    const next = ymd < today ? today : ymd;
    moveFocus.current = true;
    setFocus(next);
    setMonth(addMonths(next, 0));
  }

  function showMonth(delta: number) {
    const target = addMonths(month, delta);
    if (delta < 0 && target < addMonths(today, 0)) return;
    setMonth(target);
    setFocus(shiftMonth(focus, delta) < today ? today : shiftMonth(focus, delta));
  }

  function activate(ymd: string) {
    if (!dayInfo(ymd, sel, rules).selectable) return;
    setFocus(ymd);
    onChange(pickDay(ymd, sel));
  }

  function onKeyDown(e: React.KeyboardEvent<HTMLDivElement>) {
    const weekday = new Date(`${focus}T00:00:00Z`).getUTCDay();
    let next: string | null = null;
    switch (e.key) {
      case "ArrowLeft":
        next = addDays(focus, -1);
        break;
      case "ArrowRight":
        next = addDays(focus, 1);
        break;
      case "ArrowUp":
        next = addDays(focus, -7);
        break;
      case "ArrowDown":
        next = addDays(focus, 7);
        break;
      case "Home":
        next = addDays(focus, -weekday);
        break;
      case "End":
        next = addDays(focus, 6 - weekday);
        break;
      case "PageUp":
        next = shiftMonth(focus, e.shiftKey ? -12 : -1);
        break;
      case "PageDown":
        next = shiftMonth(focus, e.shiftKey ? 12 : 1);
        break;
      default:
        return;
    }
    e.preventDefault();
    goTo(next);
  }

  const prevDisabled = addMonths(month, -1) < addMonths(today, 0);
  const navBtn =
    "flex h-11 w-11 items-center justify-center rounded-full text-ink hover:bg-sunken focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-accent disabled:cursor-not-allowed disabled:text-line-strong disabled:hover:bg-transparent";

  return (
    <div className="select-none">
      <div className="mb-2 flex items-center justify-between">
        <button type="button" className={navBtn} onClick={() => showMonth(-1)} disabled={prevDisabled} aria-label="Previous month">
          <ChevronLeft className="h-5 w-5" aria-hidden="true" />
        </button>
        <h3 id={labelId} aria-live="polite" className="font-sans text-body font-semibold">
          {monthLabel(month)}
        </h3>
        <button type="button" className={navBtn} onClick={() => showMonth(1)} aria-label="Next month">
          <ChevronRight className="h-5 w-5" aria-hidden="true" />
        </button>
      </div>

      <p id={hintId} className="sr-only">
        Use the arrow keys to move between days, Enter to choose. First choose the pick-up day, then the return-by day.
        Booked days are unavailable.
      </p>
      <div
        ref={gridRef}
        role="grid"
        aria-labelledby={labelId}
        aria-describedby={`${hintId}${describedBy ? ` ${describedBy}` : ""}`}
        aria-multiselectable="true"
        onKeyDown={onKeyDown}
        className={`rounded-lg ${invalid ? "ring-2 ring-danger/60 ring-offset-2" : ""}`}
      >
        <div role="row" className="grid grid-cols-7">
          {WEEKDAYS.map(([short, full]) => (
            <div key={full} role="columnheader" className="py-1 text-center text-[0.75rem] font-medium text-muted">
              <abbr title={full} className="no-underline">
                {short}
              </abbr>
            </div>
          ))}
        </div>
        {weeks.map((week) => (
          <div key={week[0].ymd} role="row" className="grid grid-cols-7">
            {week.map(({ ymd, inMonth }) => {
              const info = dayInfo(ymd, sel, rules);
              const isStart = ymd === start;
              const isEnd = ymd === end;
              const inside = start !== "" && end !== "" && ymd > start && ymd < end;
              const isBooked = rules.booked.some((r) => r.startDate <= ymd && ymd < r.endDate);
              const isConflict = conflict.some((r) => r.startDate <= ymd && ymd < r.endDate);
              const day = Number(ymd.slice(8));
              const isToday = ymd === today;

              const labelParts = [longDate(ymd)];
              if (isToday) labelParts.push("today");
              if (isStart) labelParts.push("pick-up day, selected");
              else if (isEnd) labelParts.push("return-by day, selected");
              else if (inside) labelParts.push("in your dates");
              if (!info.selectable) {
                labelParts.push(
                  info.reason === "past"
                    ? "unavailable, in the past"
                    : info.reason === "booked"
                      ? isConflict
                        ? "booked, conflicts with your dates"
                        : "booked, unavailable"
                      : info.reason === "too_long"
                        ? `unavailable, more than ${maxDays} days`
                        : "unavailable, your dates would overlap a booking",
                );
              } else if (info.returnOnly) {
                labelParts.push("available as return-by day, booked from this day");
              } else if (pickingEnd && ymd > start) {
                labelParts.push("available as return-by day");
              }

              let tone: string;
              if (isConflict) tone = "bg-danger-soft text-danger-ink line-through ring-2 ring-inset ring-danger";
              else if (isStart || isEnd) tone = "bg-accent text-accent-fg font-semibold";
              else if (inside) tone = "bg-accent-soft text-accent-ink";
              else if (isBooked && !info.returnOnly) tone = "bg-clay-soft text-clay-ink line-through";
              else if (info.returnOnly) tone = "bg-clay-soft text-ink hover:bg-accent-soft";
              else if (!info.selectable) tone = "text-[#9a9388]";
              else tone = "text-ink hover:bg-sunken";

              return (
                <div
                  key={ymd}
                  role="gridcell"
                  aria-selected={isStart || isEnd || inside}
                  className={`p-0.5 ${inMonth ? "" : "invisible"}`}
                >
                  {inMonth && (
                    <button
                      type="button"
                      data-ymd={ymd}
                      tabIndex={ymd === focus ? 0 : -1}
                      aria-label={labelParts.join(", ")}
                      aria-disabled={!info.selectable || undefined}
                      aria-current={isToday ? "date" : undefined}
                      onFocus={() => setFocus(ymd)}
                      onClick={() => activate(ymd)}
                      className={`relative flex h-11 w-full items-center justify-center rounded-md text-small tabular-nums focus-visible:z-10 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ink ${tone} ${
                        info.selectable ? "cursor-pointer" : "cursor-not-allowed"
                      }`}
                    >
                      {day}
                      {isToday && !isStart && !isEnd && (
                        <span className="absolute bottom-1 h-1 w-1 rounded-full bg-ink" aria-hidden="true" />
                      )}
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        ))}
      </div>

      <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-[0.8125rem] text-muted" aria-hidden="true">
        <li className="flex items-center gap-1.5">
          <span className="h-3 w-3 rounded-sm bg-accent" /> Your dates
        </li>
        <li className="flex items-center gap-1.5">
          <span className="h-3 w-3 rounded-sm bg-clay-soft ring-1 ring-inset ring-clay/40" /> Booked
        </li>
      </ul>
    </div>
  );
}
