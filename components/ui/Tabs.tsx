"use client";

export type TabDef<T extends string> = { id: T; label: string; count?: number };

/**
 * App-wide tab strip (segmented pills, 44px touch targets). Accessible tabs pattern: roving tabindex,
 * Left/Right/Home/End keys. Render the panel yourself with role="tabpanel" and `tabPanelProps(id)`.
 */
export function Tabs<T extends string>({
  tabs,
  value,
  onChange,
  label,
  idPrefix,
}: {
  tabs: readonly TabDef<T>[];
  value: T;
  onChange: (id: T) => void;
  label: string;
  idPrefix: string;
}) {
  function onKeyDown(e: React.KeyboardEvent) {
    const i = tabs.findIndex((x) => x.id === value);
    let next: number | null = null;
    if (e.key === "ArrowRight") next = (i + 1) % tabs.length;
    else if (e.key === "ArrowLeft") next = (i - 1 + tabs.length) % tabs.length;
    else if (e.key === "Home") next = 0;
    else if (e.key === "End") next = tabs.length - 1;
    if (next === null) return;
    e.preventDefault();
    const target = tabs[next];
    onChange(target.id);
    document.getElementById(`${idPrefix}-tab-${target.id}`)?.focus();
  }

  return (
    <div
      role="tablist"
      aria-label={label}
      onKeyDown={onKeyDown}
      className="no-scrollbar mb-5 flex gap-1 overflow-x-auto rounded-lg bg-sunken p-1 ring-1 ring-inset ring-line"
    >
      {tabs.map((t) => {
        const active = t.id === value;
        return (
          <button
            key={t.id}
            type="button"
            role="tab"
            id={`${idPrefix}-tab-${t.id}`}
            aria-selected={active}
            aria-controls={`${idPrefix}-panel`}
            tabIndex={active ? 0 : -1}
            onClick={() => onChange(t.id)}
            className={`flex min-h-11 flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-md px-4 text-small font-medium focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent lg:min-h-10 lg:flex-none ${
              active ? "bg-panel text-ink shadow-xs" : "text-muted hover:text-ink"
            }`}
          >
            {t.label}
            {t.count !== undefined && t.count > 0 && (
              <span
                className={`inline-flex min-w-5 items-center justify-center rounded-full px-1.5 text-[0.75rem] font-semibold leading-5 ${
                  active ? "bg-clay text-white" : "bg-line-strong/50 text-ink"
                }`}
              >
                {t.count}
                <span className="sr-only"> items</span>
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

/** Props for the single tabpanel element that follows a <Tabs>. */
export function tabPanelProps(idPrefix: string, active: string) {
  return {
    role: "tabpanel" as const,
    id: `${idPrefix}-panel`,
    "aria-labelledby": `${idPrefix}-tab-${active}`,
    tabIndex: 0,
  };
}
