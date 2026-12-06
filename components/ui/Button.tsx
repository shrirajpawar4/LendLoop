import type { ButtonHTMLAttributes } from "react";
import { Spinner } from "./Spinner";

export type ButtonVariant = "primary" | "secondary" | "danger" | "ghost";
export type ButtonSize = "sm" | "md" | "lg";

const base =
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-md font-medium transition-colors " +
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent " +
  "disabled:cursor-not-allowed disabled:opacity-60";

const variants: Record<ButtonVariant, string> = {
  primary: "bg-accent text-accent-fg shadow-xs hover:bg-accent-hover",
  secondary: "border border-line-strong bg-panel text-ink shadow-xs hover:bg-sunken",
  danger: "bg-danger text-accent-fg hover:bg-danger-hover focus-visible:outline-danger",
  ghost: "text-muted hover:bg-line/60 hover:text-ink",
};

const sizes: Record<ButtonSize, string> = {
  // sm = 36px, md = 44px, lg = 48px. Below 1024px (touch) nothing is shorter than 44px.
  sm: "h-9 px-3.5 text-small max-lg:min-h-11",
  md: "h-11 px-5 text-small",
  lg: "h-12 px-6 text-body",
};

/** Class string so links (next/link) can look like buttons. */
export function buttonClasses(variant: ButtonVariant = "primary", size: ButtonSize = "md") {
  return `${base} ${variants[variant]} ${sizes[size]}`;
}

type Props = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
};

export function Button({ variant, size, loading, disabled, className = "", children, ...rest }: Props) {
  return (
    <button
      type="button"
      {...rest}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={`${buttonClasses(variant, size)} ${className}`}
    >
      {loading && <Spinner className="h-4 w-4" />}
      {children}
    </button>
  );
}
