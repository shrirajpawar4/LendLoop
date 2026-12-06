import type { ReactNode } from "react";
import { Wrench } from "lucide-react";

export function EmptyState({
  title,
  description,
  action,
  icon,
}: {
  title: string;
  description?: string;
  action?: ReactNode;
  icon?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center rounded-xl border border-dashed border-line-strong bg-panel/60 px-6 py-14 text-center">
      <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-accent-soft text-accent-ink" aria-hidden="true">
        {icon ?? <Wrench className="h-5 w-5" strokeWidth={1.8} />}
      </div>
      <h2 className="text-h3">{title}</h2>
      {description && <p className="mt-1 max-w-sm text-small text-muted">{description}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}
