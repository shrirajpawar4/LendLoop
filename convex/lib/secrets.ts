/** The only place Convex code reads process.env. Set with `npx convex env set NAME value`. */
export type SecretName = "N8N_WEBHOOK_SECRET" | "N8N_API_SECRET" | "ADMIN_EMAILS";

/** Returns the secret, or throws a clear error if unset/empty. */
export function getSecret(name: SecretName): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`Missing Convex env var ${name}. Set it with: npx convex env set ${name} <value>`);
  }
  return value;
}

/** Like getSecret but returns undefined when unset (for optional secrets such as ADMIN_EMAILS). */
export function getOptionalSecret(name: SecretName): string | undefined {
  return process.env[name] || undefined;
}
