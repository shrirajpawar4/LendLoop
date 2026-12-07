/**
 * Attaches the demo photos in scripts/demo-photos/ to the seed:demo tools. Run via `pnpm seed:demo` (add `-- --prod --yes` for production)
 * (after devSeed:seedDemo) or alone. Idempotent: tools that already have a photo are skipped.
 * Uploads go through Convex file storage (upload URL -> storage id -> internal attach mutation), only
 * for `seed_demo_*` users' tools. Credits: scripts/demo-photos/CREDITS.md.
 */
import { readFileSync } from "node:fs";
import { ROOT, convexRun as run, resolveTarget } from "./lib/convex-run.ts";

const target = resolveTarget(process.argv.slice(2), "attach demo photos");
const convexRun = <T>(fn: string, args: Record<string, unknown> = {}) => run<T>(target, fn, args);

const targets = convexRun<Array<{ toolId: string; slug: string }>>("devSeed:demoPhotoTargets");
if (targets.length === 0) {
  console.log("Demo photos: nothing to do (all demo tools already have a photo).");
  process.exit(0);
}
let attached = 0;
for (const { toolId, slug } of targets) {
  const bytes = readFileSync(`${ROOT}scripts/demo-photos/${slug}.jpg`);
  const uploadUrl = convexRun<string>("devSeed:demoPhotoUploadUrl");
  const res = await fetch(uploadUrl, { method: "POST", headers: { "Content-Type": "image/jpeg" }, body: bytes });
  if (!res.ok) throw new Error(`upload of ${slug} failed: HTTP ${res.status}`);
  const { storageId } = (await res.json()) as { storageId: string };
  const out = convexRun<{ attached: boolean }>("devSeed:attachDemoPhoto", { toolId, storageId });
  if (out.attached) attached++;
}
console.log(`Demo photos: attached ${attached} of ${targets.length}.`);
