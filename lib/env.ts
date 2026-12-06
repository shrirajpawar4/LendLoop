/** The only place Next app code reads process.env. Clerk's SDK reads its own keys itself. */
export function getClerkPublishableKey(): string | undefined {
  return process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY;
}
