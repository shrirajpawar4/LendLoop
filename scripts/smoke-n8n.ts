/**
 * End-to-end smoke test for the n8n automation stack. Run with `pnpm smoke:n8n`.
 *
 * Needs: `docker compose up -d` healthy, workflows imported + published, SMTP credential imported
 * (see n8n/README.md), and `npx convex dev` running (local deployment).
 *
 * Secrets are read ONLY from n8n/.env (never printed). URLs come from config/app.config.ts.
 * Test data comes from the internal-only convex/devSeed.ts via `npx convex run`.
 */
import { spawnSync } from "node:child_process";
import { createHmac } from "node:crypto";
import { readFileSync } from "node:fs";
import { appConfig } from "../config/app.config.ts";

const ROOT = new URL("..", import.meta.url).pathname;

function readEnvFile(path: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const line of readFileSync(path, "utf8").split("\n")) {
    const m = /^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/.exec(line);
    if (m) out[m[1]] = m[2].replace(/^["']|["']$/g, "");
  }
  return out;
}

const envFile = readEnvFile(`${ROOT}n8n/.env`);
const WEBHOOK_SECRET = envFile.N8N_WEBHOOK_SECRET;
if (!WEBHOOK_SECRET) {
  console.error("n8n/.env is missing N8N_WEBHOOK_SECRET");
  process.exit(2);
}

const WEBHOOK_URL = appConfig.n8n.webhookUrl;
const MAILPIT = appConfig.n8n.mailpitUrl;
const OVERDUE_WORKFLOW_ID = "lendloopOverdue1";

type Row = { name: string; ok: boolean; detail: string };
const rows: Row[] = [];
const check = (name: string, ok: boolean, detail = "") => {
  rows.push({ name, ok, detail });
};

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function convexRun<T>(fn: string, args: Record<string, unknown> = {}): T {
  // `env` sets CONVEX_AGENT_MODE for the local anonymous deployment and inherits the rest.
  const res = spawnSync("env", ["CONVEX_AGENT_MODE=anonymous", "npx", "convex", "run", fn, JSON.stringify(args)], {
    cwd: ROOT, encoding: "utf8",
  });
  if (res.status !== 0) throw new Error(`convex run ${fn} failed: ${res.stderr.trim().slice(0, 400)}`);
  const start = res.stdout.search(/[[{]/);
  return (start < 0 ? undefined : JSON.parse(res.stdout.slice(start))) as T; // null results print nothing
}

type Inspect = {
  event: { status: string; attempts: number; processedAt: number | null; notifiedAt: number | null; lastError: string | null } | null;
  failures: Array<{ executionId: string; workflowName: string; status: string; lastNodeExecuted: string | null; errorSummary: string }>;
  reminderLogs: Array<{ idempotencyKey: string; status: string; error: string | null }>;
};
const inspect = (a: { eventId?: string; loanId?: string }) => convexRun<Inspect>("devSeed:inspect", a);

async function mailCount(to: string): Promise<number> {
  const res = await fetch(`${MAILPIT}/api/v1/search?query=${encodeURIComponent(`to:${to}`)}`);
  const body = (await res.json()) as { messages_count?: number; total?: number; messages?: unknown[] };
  return body.messages?.length ?? 0;
}

async function waitFor<T>(fn: () => Promise<T> | T, done: (v: T) => boolean, timeoutMs = 30000): Promise<T> {
  const t0 = Date.now();
  let v = await fn();
  while (!done(v) && Date.now() - t0 < timeoutMs) {
    await sleep(1000);
    v = await fn();
  }
  return v;
}

function signedHeaders(body: string, opts: { tsOffset?: number; secret?: string } = {}) {
  const ts = String(Math.floor(Date.now() / 1000) + (opts.tsOffset ?? 0));
  const sig = createHmac("sha256", opts.secret ?? WEBHOOK_SECRET).update(`${ts}.${body}`).digest("hex");
  return { "Content-Type": "application/json", "X-LendLoop-Timestamp": ts, "X-LendLoop-Signature": `sha256=${sig}` };
}

async function send(body: string, headers: Record<string, string>) {
  const res = await fetch(WEBHOOK_URL, { method: "POST", headers, body });
  const text = await res.text();
  let json: Record<string, unknown> = {};
  try { json = JSON.parse(text) as Record<string, unknown>; } catch { /* non-JSON body */ }
  return { status: res.status, json };
}

function payloadFor(eventId: string, email: string, over: Record<string, unknown> = {}) {
  return {
    eventId, type: "request.created", occurredAt: new Date().toISOString(),
    recipient: { email, name: 'Léa "Lender" Ünï' }, tool: { name: "Smoke drill" },
    request: { id: "smoke-req", startDate: "2030-01-10", endDate: "2030-01-12" }, ...over,
  };
}

async function main() {
  const tag = Date.now().toString(36);

  // --- reachability ---
  const health = await fetch(`${appConfig.n8n.baseUrl}/healthz`).then((r) => r.ok).catch(() => false);
  check("n8n reachable (/healthz)", health);
  const mp = await fetch(`${MAILPIT}/api/v1/info`).then((r) => r.ok).catch(() => false);
  check("Mailpit reachable (API)", mp);
  if (!health || !mp) return;

  // --- request notifications ---
  const seeded = convexRun<{ eventId: string; recipientEmail: string }>("devSeed:createPendingEvent", { tag: `req${tag}` });
  const { eventId, recipientEmail } = seeded;
  const body = JSON.stringify(payloadFor(eventId, recipientEmail));

  const bad = await send(body, signedHeaders(body, { secret: "not-the-secret" }));
  check("bad signature -> 401", bad.status === 401, `got ${bad.status}`);

  const unsigned = await send(body, { "Content-Type": "application/json" });
  check("missing signature -> 401", unsigned.status === 401, `got ${unsigned.status}`);

  const tampered = await send(body.replace("Smoke drill", "Smoke dril1"), signedHeaders(body));
  check("tampered body -> 401", tampered.status === 401, `got ${tampered.status}`);

  const stale = await send(body, signedHeaders(body, { tsOffset: -(appConfig.webhook.signatureToleranceSeconds + 60) }));
  check("stale timestamp -> 401", stale.status === 401, `got ${stale.status}`);

  const future = await send(body, signedHeaders(body, { tsOffset: appConfig.webhook.signatureToleranceSeconds + 60 }));
  check("future timestamp -> 401", future.status === 401, `got ${future.status}`);

  check("rejected requests sent no mail and claimed nothing", (await mailCount(recipientEmail)) === 0 && inspect({ eventId }).event?.processedAt === null);

  const badPayload = JSON.stringify(payloadFor(eventId, recipientEmail, { type: "request.exploded" }));
  const invalid = await send(badPayload, signedHeaders(badPayload));
  check("valid signature, invalid payload -> 400", invalid.status === 400, `got ${invalid.status}`);

  const ok = await send(body, signedHeaders(body));
  check("valid signed event -> 200 {ok:true}", ok.status === 200 && ok.json.ok === true, `got ${ok.status} ${JSON.stringify(ok.json)}`);
  const afterOk = await waitFor(() => mailCount(recipientEmail), (n) => n >= 1, 10000);
  check("one email in Mailpit for the event", afterOk === 1, `count=${afterOk}`);
  const state = inspect({ eventId }).event;
  check("Convex marked event delivered + notified", state?.status === "delivered" && state.notifiedAt !== null, JSON.stringify(state));

  const dup = await send(body, signedHeaders(body));
  check("same event again -> 200 {duplicate:true}", dup.status === 200 && dup.json.duplicate === true, `got ${dup.status} ${JSON.stringify(dup.json)}`);
  await sleep(1500);
  check("duplicate sent no second email", (await mailCount(recipientEmail)) === 1);

  // --- Convex -> n8n end to end (real enqueueEvent + deliver action) ---
  const live = convexRun<{ eventId: string; recipientEmail: string }>("devSeed:createPendingEvent", { tag: `live${tag}`, deliver: true });
  const liveState = await waitFor(() => inspect({ eventId: live.eventId }).event, (e) => e?.status === "delivered" && e.notifiedAt !== null, 30000);
  check("Convex deliver -> n8n -> email -> result (end to end)", liveState?.status === "delivered" && liveState.notifiedAt !== null, JSON.stringify(liveState));
  check("end-to-end event produced exactly one email", (await mailCount(live.recipientEmail)) === 1);

  // --- overdue reminders ---
  const loan = convexRun<{ loanId: string; borrowerEmail: string }>("devSeed:createOverdueLoan", { tag: `od${tag}` });
  try {
    const runWorkflow = () => {
      // The broker port override avoids clashing with the running n8n's task runner broker (5679).
      const r = spawnSync(
        "docker",
        ["compose", "exec", "-T", "-e", "N8N_RUNNERS_BROKER_PORT=5680", "n8n", "n8n", "execute", `--id=${OVERDUE_WORKFLOW_ID}`],
        { cwd: ROOT, encoding: "utf8" },
      );
      return r.status === 0 && /"status":\s*"success"/.test(r.stdout);
    };
    check("overdue workflow run #1 succeeded", runWorkflow());
    check("overdue workflow run #2 succeeded", runWorkflow());
    const logs = inspect({ loanId: loan.loanId }).reminderLogs;
    check("exactly one reminderLog, status sent", logs.length === 1 && logs[0].status === "sent", JSON.stringify(logs));
    const mails = await mailCount(loan.borrowerEmail);
    check("exactly one reminder email in Mailpit", mails === 1, `count=${mails}`);
  } finally {
    convexRun("devSeed:returnLoan", { loanId: loan.loanId });
  }

  // --- error handler: unknown event id -> claim 404 -> workflow fails -> automationFailures row ---
  const unknownId = `smoke-unknown-${tag}`;
  const failBody = JSON.stringify(payloadFor(unknownId, `nobody-${tag}@seed.lendloop.test`));
  const failRes = await send(failBody, signedHeaders(failBody));
  check("unknown event -> 502 claim_failed", failRes.status === 502, `got ${failRes.status} ${JSON.stringify(failRes.json)}`);
  const failures = await waitFor(() => inspect({ eventId: unknownId }).failures, (f) => f.length > 0, 20000);
  check(
    "error handler wrote an automationFailures row (with eventId)",
    failures.length === 1 && failures[0].workflowName.includes("Request notifications"),
    JSON.stringify(failures.map((f) => ({ wf: f.workflowName, node: f.lastNodeExecuted }))),
  );
}

try {
  await main();
} catch (err) {
  check("script error", false, err instanceof Error ? err.message : String(err));
}

const width = Math.max(...rows.map((r) => r.name.length));
console.log("\nn8n smoke test");
console.log("=".repeat(width + 12));
for (const r of rows) console.log(`${r.ok ? "PASS" : "FAIL"}  ${r.name.padEnd(width)}${r.ok || !r.detail ? "" : `  <- ${r.detail}`}`);
const failed = rows.filter((r) => !r.ok).length;
console.log("=".repeat(width + 12));
console.log(`${rows.length - failed}/${rows.length} passed`);
process.exit(failed ? 1 : 0);
