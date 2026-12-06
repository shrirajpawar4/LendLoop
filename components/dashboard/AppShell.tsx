"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useQuery } from "convex/react";
import { ClipboardList, Compass, Inbox, Plus, Wrench, type LucideIcon } from "lucide-react";
import { api } from "@/convex/_generated/api";
import { buttonClasses } from "@/components/ui/Button";
import { ErrorBoundary } from "@/components/ui/ErrorBoundary";
import { Wordmark } from "@/components/ui/Wordmark";
import { useUserReady } from "@/components/UserSync";
import { AccountMenu } from "./AccountMenu";

type NavItem = { href: string; label: string; Icon: LucideIcon; badge?: boolean };

const NAV: NavItem[] = [
  { href: "/dashboard", label: "Browse", Icon: Compass },
  { href: "/my-listings", label: "My tools", Icon: Wrench },
  { href: "/my-requests", label: "Requests", Icon: ClipboardList },
  { href: "/incoming-requests", label: "Incoming", Icon: Inbox, badge: true },
];

function isActive(pathname: string, href: string) {
  if (href === "/dashboard") {
    return pathname === href || (pathname.startsWith("/tools/") && !pathname.startsWith("/tools/new"));
  }
  return pathname === href || pathname.startsWith(`${href}/`);
}

function useIncomingCount() {
  const ready = useUserReady();
  const incoming = useQuery(api.requests.listIncoming, ready ? {} : "skip");
  return incoming?.length ?? 0;
}

function CountBadge({ count, className = "" }: { count: number; className?: string }) {
  if (count <= 0) return null;
  return (
    <span
      className={`inline-flex min-w-5 items-center justify-center rounded-full bg-clay px-1.5 text-[0.6875rem] font-semibold leading-5 text-white ${className}`}
    >
      {count > 99 ? "99+" : count}
      <span className="sr-only"> waiting</span>
    </span>
  );
}

function DesktopNav() {
  const pathname = usePathname();
  const count = useIncomingCount();
  return (
    <nav aria-label="Main" className="ml-6 hidden items-center gap-1 lg:flex">
      {NAV.map(({ href, label, Icon, badge }) => {
        const active = isActive(pathname, href);
        return (
          <Link
            key={href}
            href={href}
            aria-current={active ? "page" : undefined}
            className={`relative flex h-10 items-center gap-2 rounded-md px-3.5 text-small font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent ${
              active ? "bg-accent-soft text-accent-ink" : "text-muted hover:bg-sunken hover:text-ink"
            }`}
          >
            <Icon className="h-4 w-4" aria-hidden="true" />
            {label}
            {badge && <CountBadge count={count} />}
            {active && <span className="absolute inset-x-3.5 -bottom-2 h-0.5 rounded-full bg-accent" aria-hidden="true" />}
          </Link>
        );
      })}
    </nav>
  );
}

function TabBar() {
  const pathname = usePathname();
  const count = useIncomingCount();
  const tab = (item: NavItem) => {
    const active = isActive(pathname, item.href);
    return (
      <li key={item.href} className="flex-1">
        <Link
          href={item.href}
          aria-current={active ? "page" : undefined}
          className={`flex min-h-14 flex-col items-center justify-center gap-0.5 text-[0.6875rem] font-medium focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent ${
            active ? "text-accent-ink" : "text-muted"
          }`}
        >
          <span className="relative">
            <item.Icon className="h-6 w-6" strokeWidth={active ? 2.2 : 1.8} aria-hidden="true" />
            {item.badge && <CountBadge count={count} className="absolute -right-3 -top-2 !min-w-4 !px-1 !text-[0.625rem] !leading-4" />}
          </span>
          {item.label}
        </Link>
      </li>
    );
  };
  return (
    <nav
      aria-label="Main"
      className="safe-bottom fixed inset-x-0 bottom-0 z-40 border-t border-line bg-panel/95 backdrop-blur-sm lg:hidden"
    >
      <ul className="mx-auto flex max-w-xl items-end px-1">
        {tab(NAV[0])}
        {tab(NAV[1])}
        <li className="flex flex-1 justify-center">
          <Link
            href="/tools/new"
            aria-label="List a tool"
            className="-mt-5 flex h-14 w-14 flex-col items-center justify-center rounded-full bg-accent text-accent-fg shadow-md ring-4 ring-surface hover:bg-accent-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          >
            <Plus className="h-7 w-7" strokeWidth={2.4} aria-hidden="true" />
          </Link>
        </li>
        {tab(NAV[2])}
        {tab(NAV[3])}
      </ul>
    </nav>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-30 border-b border-line bg-surface/90 backdrop-blur-md">
        <div className="mx-auto flex h-14 max-w-6xl items-center gap-3 px-4 sm:px-6">
          <Wordmark href="/dashboard" />
          <DesktopNav />
          <div className="ml-auto flex items-center gap-3">
            <Link href="/tools/new" className={`${buttonClasses("primary", "sm")} max-lg:hidden`}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              List a tool
            </Link>
            <AccountMenu />
          </div>
        </div>
      </header>
      {/* Bottom padding keeps content clear of the fixed tab bar (56px + FAB overhang + safe area). */}
      <main className="mx-auto max-w-6xl px-4 pb-[calc(6.5rem+env(safe-area-inset-bottom))] pt-6 sm:px-6 sm:pt-8 lg:pb-12">
        <ErrorBoundary resetKey={pathname}>{children}</ErrorBoundary>
      </main>
      <TabBar />
    </div>
  );
}
