/** Shared helper for seed scripts: `npx convex run` against the local (anonymous) or production deployment. */
import { spawnSync } from "node:child_process";
import { appConfig } from "../../config/app.config.ts";

export const ROOT = new URL("../..", import.meta.url).pathname;

export type Target = { prod: boolean; url: string };

/**
 * Resolves the target from CLI flags. `--prod` needs an explicit `--yes` and a filled-in production URL,
 * and the target URL is printed before anything is written.
 */
export function resolveTarget(argv: string[], action: string): Target {
  const prod = argv.includes("--prod");
  const url = prod ? appConfig.environments.production.convexUrl : appConfig.environments.local.convexUrl;
  if (prod) {
    if (url.includes("TODO-deploy") /* same marker as config/environment.ts (not imported: node strip-types needs .ts specifiers) */) {
      console.error("Production Convex URL is still a TODO(deploy) placeholder in config/app.config.ts. Fill it in first (DEPLOY.md).");
      process.exit(2);
    }
    if (!argv.includes("--yes")) {
      console.error(`Refusing to ${action} on PRODUCTION (${url}) without --yes. Re-run with --prod --yes if that is what you want.`);
      process.exit(2);
    }
  }
  console.log(`Target: ${prod ? "PRODUCTION" : "local"} deployment ${url} (${action})`);
  return { prod, url };
}

export function convexRun<T>(target: Target, fn: string, args: Record<string, unknown> = {}): T {
  const base = target.prod ? ["npx", "convex", "run", "--prod"] : ["env", "CONVEX_AGENT_MODE=anonymous", "npx", "convex", "run"];
  const [cmd, ...rest] = base;
  const res = spawnSync(cmd, [...rest, fn, JSON.stringify(args)], { cwd: ROOT, encoding: "utf8" });
  if (res.status !== 0) throw new Error(`convex run ${fn} failed: ${res.stderr.trim().slice(0, 400)}`);
  const start = res.stdout.search(/[[{"]/);
  return (start < 0 ? undefined : JSON.parse(res.stdout.slice(start))) as T;
}
