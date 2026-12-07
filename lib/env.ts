import { appConfig } from "@/config/app.config";

/** The only place Next app code reads process.env. Clerk's SDK reads its own keys itself. */
export function getClerkPublishableKey(): string | undefined {
  return process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY;
}

/**
 * Convex deployment URL for the browser. NEXT_PUBLIC_CONVEX_URL is tooling-managed (not a secret): `npx convex dev`
 * writes it to .env.local and `npx convex deploy --cmd 'pnpm build'` sets it at build time on Vercel.
 * Falls back to the local deployment from config.
 */
export function getConvexUrl(): string {
  return process.env.NEXT_PUBLIC_CONVEX_URL || appConfig.environments.local.convexUrl;
}
