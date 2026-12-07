/**
 * `pnpm seed:demo` / `pnpm seed:clean` (local) and with `-- --prod --yes` (production Convex deployment).
 * Only internal functions in convex/devSeed.ts are called (via `convex run`, which has admin access).
 */
import { spawnSync } from "node:child_process";
import { ROOT, convexRun, resolveTarget } from "./lib/convex-run.ts";

const [action, ...flags] = process.argv.slice(2);
if (action !== "demo" && action !== "clean") {
  console.error("Usage: seed.ts <demo|clean> [--prod --yes]");
  process.exit(2);
}
const target = resolveTarget(flags, action === "demo" ? "seed demo data" : "purge seed data");

if (action === "clean") {
  console.log(JSON.stringify(convexRun(target, "devSeed:purgeSeedData")));
} else {
  console.log(JSON.stringify(convexRun(target, "devSeed:seedDemo")));
  const photos = spawnSync(
    "node",
    ["--experimental-strip-types", "--disable-warning=ExperimentalWarning", "--disable-warning=MODULE_TYPELESS_PACKAGE_JSON",
      `${ROOT}scripts/seed-demo-photos.ts`, ...flags],
    { cwd: ROOT, stdio: "inherit" },
  );
  process.exit(photos.status ?? 1);
}
