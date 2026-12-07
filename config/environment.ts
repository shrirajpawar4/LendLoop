import { appConfig } from "./app.config";

export type EnvironmentName = keyof typeof appConfig.environments;

/** Marker left in unfilled production placeholders in app.config.ts. */
export const DEPLOY_PLACEHOLDER = "TODO-deploy";

/**
 * Picks the environment from a Convex deployment's built-in CONVEX_SITE_URL.
 * `local` when it points at this machine (127.0.0.1 / localhost), otherwise `production`.
 * An unset value is treated as `production` so a misconfigured cloud deployment never talks to localhost.
 */
export function selectEnvironment(convexSiteUrl: string | undefined): EnvironmentName {
  try {
    const url = new URL((convexSiteUrl ?? "").trim());
    const loopback = url.hostname === "127.0.0.1" || url.hostname === "localhost";
    return url.protocol === "http:" && loopback ? "local" : "production";
  } catch {
    return "production";
  }
}

export function environmentConfig(name: EnvironmentName) {
  return appConfig.environments[name];
}

/** True while a value still holds an unfilled TODO(deploy) placeholder. */
export function isPlaceholder(value: string): boolean {
  return value.includes(DEPLOY_PLACEHOLDER);
}
