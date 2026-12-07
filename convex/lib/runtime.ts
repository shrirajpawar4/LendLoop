import { environmentConfig, selectEnvironment, type EnvironmentName } from "../../config/environment";

/**
 * Convex-side environment selection. Reads the deployment's built-in CONVEX_SITE_URL (provided by Convex
 * on every deployment; typed in convex/_generated/server.d.ts). Exempt from the process.env lint ban
 * together with secrets.ts.
 */
export function getEnvironmentName(): EnvironmentName {
  return selectEnvironment(process.env.CONVEX_SITE_URL);
}

export function getEnvironment() {
  return environmentConfig(getEnvironmentName());
}
