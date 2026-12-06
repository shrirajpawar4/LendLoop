"use client";

import { useEffect, useId, useRef, useState } from "react";
import Link from "next/link";
import { useClerk } from "@clerk/nextjs";
import { useQuery } from "convex/react";
import { LogOut, Shield, User } from "lucide-react";
import { api } from "@/convex/_generated/api";
import { useUserReady } from "@/components/UserSync";

function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const letters = (parts[0]?.[0] ?? "N") + (parts.length > 1 ? parts[parts.length - 1][0] : "");
  return letters.toUpperCase();
}

/** Avatar button + popover menu: profile, admin (admins only) and sign out. */
export function AccountMenu() {
  const ready = useUserReady();
  const me = useQuery(api.users.me, ready ? {} : "skip");
  const { signOut } = useClerk();
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const menuId = useId();

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        buttonRef.current?.focus();
      }
    };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    rootRef.current?.querySelector<HTMLElement>("[role=menuitem]")?.focus();
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const item =
    "flex min-h-11 w-full items-center gap-3 rounded-md px-3 text-left text-small font-medium text-ink hover:bg-sunken focus-visible:bg-sunken focus-visible:outline-none";

  return (
    <div ref={rootRef} className="relative">
      <button
        ref={buttonRef}
        type="button"
        aria-label="Account menu"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        onClick={() => setOpen((o) => !o)}
        className="flex h-11 w-11 items-center justify-center rounded-full bg-accent-soft text-small font-semibold text-accent-ink ring-1 ring-inset ring-line-strong hover:bg-line focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent lg:h-10 lg:w-10"
      >
        {me ? initials(me.name) : <span className="h-4 w-4 animate-pulse rounded-full bg-line-strong" />}
      </button>
      {open && (
        <div
          id={menuId}
          role="menu"
          aria-label="Account"
          className="absolute right-0 top-full z-50 mt-2 w-64 rounded-lg border border-line bg-panel p-1.5 shadow-lg"
        >
          <div className="border-b border-line px-3 pb-2.5 pt-2">
            <p className="truncate text-small font-semibold">{me?.name ?? "Your account"}</p>
            {me?.email && <p className="truncate text-[0.8125rem] text-muted">{me.email}</p>}
          </div>
          <div className="pt-1.5">
            <Link role="menuitem" href="/profile" className={item} onClick={() => setOpen(false)}>
              <User className="h-4 w-4 text-muted" aria-hidden="true" />
              Profile
            </Link>
            {me?.role === "admin" && (
              <Link role="menuitem" href="/admin" className={item} onClick={() => setOpen(false)}>
                <Shield className="h-4 w-4 text-muted" aria-hidden="true" />
                Admin
              </Link>
            )}
            <button
              type="button"
              role="menuitem"
              className={item}
              onClick={() => {
                setOpen(false);
                void signOut({ redirectUrl: "/" });
              }}
            >
              <LogOut className="h-4 w-4 text-muted" aria-hidden="true" />
              Sign out
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
