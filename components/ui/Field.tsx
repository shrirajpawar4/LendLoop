import { AlertCircle } from "lucide-react";
import { useId, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from "react";

const control =
  "w-full rounded-md border border-line-strong aria-[invalid=true]:border-danger aria-[invalid=true]:bg-danger-soft/40 bg-panel px-3 text-ink shadow-xs placeholder:text-[#746d62] " +
  "focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-accent focus-visible:border-accent " +
  "disabled:bg-surface disabled:text-muted";

type ControlProps = { id: string; "aria-describedby"?: string; "aria-invalid"?: true };

/**
 * Label + control + hint (+ character counter + inline error). Children is a render prop receiving
 * id / aria-describedby / aria-invalid for the control. The counter is announced politely and kept apart
 * from the hint; the error is linked with aria-describedby and marks the control aria-invalid.
 */
export function Field({
  label,
  hint,
  counter,
  error,
  children,
}: {
  label: string;
  hint?: ReactNode;
  /** e.g. "12/1000". Shown on the right under the control. */
  counter?: string;
  error?: string | null;
  children: (props: ControlProps) => ReactNode;
}) {
  const id = useId();
  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;
  const describedBy = [hint ? hintId : null, error ? errorId : null].filter(Boolean).join(" ") || undefined;
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="block text-small font-medium">
        {label}
      </label>
      {children({ id, "aria-describedby": describedBy, ...(error ? { "aria-invalid": true as const } : {}) })}
      {error && (
        <p id={errorId} className="flex items-start gap-1.5 text-small font-medium text-danger-ink">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          {error}
        </p>
      )}
      {(hint || counter) && (
        <div className="flex items-start justify-between gap-3 text-[0.8125rem] text-muted">
          {hint ? <p id={hintId}>{hint}</p> : <span />}
          {counter && <p aria-hidden="true" className="shrink-0 tabular-nums">{counter}</p>}
        </div>
      )}
    </div>
  );
}

export function Input({ className = "", ...rest }: InputHTMLAttributes<HTMLInputElement>) {
  return <input {...rest} className={`${control} h-11 ${className}`} />;
}

export function Select({ className = "", ...rest }: SelectHTMLAttributes<HTMLSelectElement>) {
  return <select {...rest} className={`${control} h-11 ${className}`} />;
}

export function Textarea({ className = "", ...rest }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea {...rest} className={`${control} min-h-24 py-2.5 ${className}`} />;
}
