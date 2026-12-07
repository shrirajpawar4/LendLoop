/** Prefix on every seeded users.clerkId; purge deletes only users with this prefix. */
export const SEED_PREFIX = "seed_";
/** Seeded demo neighbours (fake @example.test addresses). Never emailed. */
export const DEMO_SEED_PREFIX = `${SEED_PREFIX}demo_`;

/** True for seeded demo neighbours. Smoke seed users (seed_smoke_*) are intentionally NOT included. */
export function isDemoSeedUser(user: { clerkId: string }): boolean {
  return user.clerkId.startsWith(DEMO_SEED_PREFIX);
}
