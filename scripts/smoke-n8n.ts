/**
 * End-to-end smoke test for the n8n automation stack. Run with `pnpm smoke:n8n`.
 *
 * Needs: `docker compose up -d` healthy, workflows imported + published, SMTP credential imported
 * (see n8n/README.md), and `npx convex dev` running (local deployment).
 *
 * Modes: `pnpm smoke:n8n` checks the mailpit provider; `pnpm smoke:n8n resend` (or smoke:n8n:resend) runs the
 * same flows with EMAIL_PROVIDER=resend against a local fake Resend API (see resend* helpers below). The
 * resend run recreates the n8n container with a temporary compose override and ALWAYS restores the
 * mailpit configuration afterwards. No real Resend key is needed; a dummy value is injected for the run only.
 *
 * Secrets are read ONLY from n8n/.env (never printed). URLs come from config/app.config.ts.
 * Test data comes from the internal-only convex/devSeed.ts via `npx convex run`.
 */
import { spawn, spawnSync } from "node:child_process";
import { createHmac } from "node:crypto";
import { readFileSync, writeFileSync, rmSync } from "node:fs";
import { createServer, type Server } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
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

const WEBHOOK_URL = appConfig.environments.local.n8nWebhookUrl;
const MAILPIT = appConfig.n8n.mailpitUrl;
const RESEND_MODE = process.argv.slice(2).includes("resend");
const OVERDUE_WORKFLOW_ID = "lendloopOverdue1";

type Row = { name: string; ok: boolean; detail: string };
const rows: Row[] = [];
const check = (name: string, ok: boolean, detail = "") => {
  rows.push({ name, ok, detail });
};

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

// ---- fake Resend API + n8n provider switching -------------------------------------------------------
type FakeRequest = { path: string; hasBearer: boolean; body: { from?: string; to?: string[]; subject?: string; text?: string } };
const fakeRequests: FakeRequest[] = [];
let fakeServer: Server | undefined;
let fakePort = 0;
const OVERRIDE_FILE = join(tmpdir(), "lendloop-smoke-compose.override.yml");

function startFakeResend(): Promise<void> {
  return new Promise((resolve) => {
    fakeServer = createServer((req, res) => {
      const chunks: Buffer[] = [];
      req.on("data", (c: Buffer) => chunks.push(c));
      req.on("end", () => {
        let body: FakeRequest["body"] = {};
        try { body = JSON.parse(Buffer.concat(chunks).toString("utf8")) as FakeRequest["body"]; } catch { /* keep empty */ }
        fakeRequests.push({ path: req.url ?? "", hasBearer: /^Bearer \S+$/.test(String(req.headers.authorization ?? "")), body });
        const fail = (body.to ?? []).some((t) => t.includes("fail"));
        res.writeHead(fail ? 500 : 200, { "Content-Type": "application/json" });
        res.end(JSON.stringify(fail ? { message: "simulated failure" } : { id: "fake-email-id" }));
      });
    });
    // Listens on all interfaces so the container can reach it via host.docker.internal (test-only, no secrets).
    fakeServer.listen(0, "0.0.0.0", () => {
      fakePort = (fakeServer!.address() as { port: number }).port;
      resolve();
    });
  });
}
const sentTo = (to: string) => fakeRequests.filter((r) => (r.body.to ?? []).includes(to));

function compose(args: string[]) {
  return spawnSync("docker", ["compose", ...args], { cwd: ROOT, encoding: "utf8" });
}

async function waitN8nReady(): Promise<boolean> {
  // Healthy and the production webhook registered (an unsigned POST gives 401, not 404).
  const ready = async () => {
    try {
      if (!(await fetch(`${appConfig.environments.local.n8nBaseUrl}/healthz`)).ok) return false;
      const r = await fetch(WEBHOOK_URL, { method: "POST", body: "{}" });
      return r.status === 401;
    } catch { return false; }
  };
  return await waitFor(ready, (ok) => ok, 90000);
}

/** Recreates the n8n container with the given email provider; undefined restores the base compose file. */
async function setProvider(provider?: string, redirectTo?: string): Promise<boolean> {
  const files = ["-f", "docker-compose.yml"];
  if (provider) {
    // Dummy, non-secret key for the mock run only. Overrides RESEND_API_KEY from n8n/.env.
    writeFileSync(OVERRIDE_FILE, [
      "services:", "  n8n:", "    environment:",
      `      EMAIL_PROVIDER: ${provider}`,
      `      RESEND_API_BASE: http://host.docker.internal:${fakePort}`,
      "      RESEND_API_KEY: dummy-key-for-mock-run",
      ...(redirectTo ? [`      EMAIL_REDIRECT_TO: ${redirectTo}`] : []),
    ].join("\n") + "\n");
    files.push("-f", OVERRIDE_FILE);
  }
  const r = compose([...files, "up", "-d", "--force-recreate", "n8n"]);
  return r.status === 0 && (await waitN8nReady());
}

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
  if (RESEND_MODE) return sentTo(to).length;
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
    recipient: { email, name: 'Léa "Lender" Ünï' }, tool: { name: "Cordless Drill" },
    request: { id: "smoke-req", startDate: "2030-01-10", endDate: "2030-01-12" }, ...over,
  };
}

async function main() {
  const tag = Date.now().toString(36);

  // --- reachability ---
  const health = await fetch(`${appConfig.environments.local.n8nBaseUrl}/healthz`).then((r) => r.ok).catch(() => false);
  check("n8n reachable (/healthz)", health);
  const mp = RESEND_MODE ? true : await fetch(`${MAILPIT}/api/v1/info`).then((r) => r.ok).catch(() => false);
  if (!RESEND_MODE) check("Mailpit reachable (API)", mp);
  if (!health || !mp) return;
  if (RESEND_MODE) {
    await startFakeResend();
    check("n8n restarted with EMAIL_PROVIDER=resend (fake Resend API)", await setProvider("resend"));
  }

  // --- request notifications ---
  const seeded = convexRun<{ eventId: string; recipientEmail: string }>("devSeed:createPendingEvent", { tag: `req${tag}` });
  const { eventId, recipientEmail } = seeded;
  const body = JSON.stringify(payloadFor(eventId, recipientEmail));

  const bad = await send(body, signedHeaders(body, { secret: "not-the-secret" }));
  check("bad signature -> 401", bad.status === 401, `got ${bad.status}`);

  const unsigned = await send(body, { "Content-Type": "application/json" });
  check("missing signature -> 401", unsigned.status === 401, `got ${unsigned.status}`);

  const tampered = await send(body.replace("Cordless Drill", "Cordless Dril1"), signedHeaders(body));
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
  check(RESEND_MODE ? "one Resend API call for the event" : "one email in Mailpit for the event", afterOk === 1, `count=${afterOk}`);
  if (RESEND_MODE) {
    const r = sentTo(recipientEmail)[0];
    check(
      "Resend request well-formed (POST /emails, bearer present, to/from/subject/text)",
      !!r && r.path === "/emails" && r.hasBearer && r.body.to?.length === 1 && !!r.body.from?.includes("@")
        && /borrow request/i.test(r.body.subject ?? "") && /Cordless Drill/.test(r.body.text ?? ""),
      JSON.stringify(r && { path: r.path, hasBearer: r.hasBearer, to: r.body.to, subject: r.body.subject }),
    );
  }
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
    // Async spawn (not spawnSync): the fake Resend server in this process must keep serving while n8n runs.
    const runWorkflow = () =>
      new Promise<boolean>((resolve) => {
        // The broker port override avoids clashing with the running n8n's task runner broker (5679).
        const child = spawn(
          "docker",
          ["compose", "exec", "-T", "-e", "N8N_RUNNERS_BROKER_PORT=5680", "n8n", "n8n", "execute", `--id=${OVERDUE_WORKFLOW_ID}`],
          { cwd: ROOT },
        );
        let out = "";
        child.stdout.on("data", (c: Buffer) => (out += c.toString()));
        child.on("close", (code) => resolve(code === 0 && /"status":\s*"success"/.test(out)));
      });
    check("overdue workflow run #1 succeeded", await runWorkflow());
    check("overdue workflow run #2 succeeded", await runWorkflow());
    const logs = inspect({ loanId: loan.loanId }).reminderLogs;
    check("exactly one reminderLog, status sent", logs.length === 1 && logs[0].status === "sent", JSON.stringify(logs));
    const mails = await mailCount(loan.borrowerEmail);
    check(RESEND_MODE ? "exactly one reminder Resend API call" : "exactly one reminder email in Mailpit", mails === 1, `count=${mails}`);
  } finally {
    convexRun("devSeed:returnLoan", { loanId: loan.loanId });
  }

  // --- error handler: unknown event id -> claim 404 -> workflow fails -> automationFailures row ---
  const unknownId = `smoke-unknown-${tag}`;
  const failBody = JSON.stringify(payloadFor(unknownId, `nobody-${tag}@example.test`));
  const failRes = await send(failBody, signedHeaders(failBody));
  check("unknown event -> 502 claim_failed", failRes.status === 502, `got ${failRes.status} ${JSON.stringify(failRes.json)}`);
  const failures = await waitFor(() => inspect({ eventId: unknownId }).failures, (f) => f.length > 0, 20000);
  check(
    "error handler wrote an automationFailures row (with eventId)",
    failures.length === 1 && failures[0].workflowName.includes("Request notifications"),
    JSON.stringify(failures.map((f) => ({ wf: f.workflowName, node: f.lastNodeExecuted }))),
  );

  if (RESEND_MODE) {
    // Resend answers 500 -> result failed -> 502 email_failed, no crash.
    const bad = convexRun<{ eventId: string; recipientEmail: string }>("devSeed:createPendingEvent", { tag: `fail${tag}` });
    const badBody = JSON.stringify(payloadFor(bad.eventId, bad.recipientEmail));
    const badRes = await send(badBody, signedHeaders(badBody));
    check("Resend 500 -> 502 email_failed", badRes.status === 502 && badRes.json.error === "email_failed", `got ${badRes.status} ${JSON.stringify(badRes.json)}`);
    check("failed send reached the (fake) API once", sentTo(bad.recipientEmail).length === 1);

    // Demo redirect: EMAIL_REDIRECT_TO reroutes every email, prefixes the subject and notes the original recipient.
    const REDIRECT = "demo-inbox@example.test";
    check("n8n restarted with EMAIL_REDIRECT_TO set", await setProvider("resend", REDIRECT));
    const red = convexRun<{ eventId: string; recipientEmail: string }>("devSeed:createPendingEvent", { tag: `red${tag}` });
    const redBody = JSON.stringify(payloadFor(red.eventId, red.recipientEmail));
    const redRes = await send(redBody, signedHeaders(redBody));
    check("redirected event -> 200 {ok:true}", redRes.status === 200 && redRes.json.ok === true, `got ${redRes.status} ${JSON.stringify(redRes.json)}`);
    const redirected = sentTo(REDIRECT);
    const rr = redirected[0];
    check(
      "redirect: exactly one email to EMAIL_REDIRECT_TO, none to the original recipient",
      redirected.length === 1 && rr.body.to?.length === 1 && sentTo(red.recipientEmail).length === 0,
      `redirected=${redirected.length} original=${sentTo(red.recipientEmail).length}`,
    );
    check(
      "redirect: subject prefixed [demo -> original], body names the original recipient",
      !!rr && (rr.body.subject ?? "").startsWith(`[demo \u2192 ${red.recipientEmail}] `) && (rr.body.text ?? "").includes(red.recipientEmail),
      JSON.stringify(rr && { subject: rr.body.subject }),
    );

    // Unknown provider fails loudly through the same failure path.
    check("n8n restarted with EMAIL_PROVIDER=bogus", await setProvider("bogus"));
    const unk = convexRun<{ eventId: string; recipientEmail: string }>("devSeed:createPendingEvent", { tag: `unk${tag}` });
    const unkBody = JSON.stringify(payloadFor(unk.eventId, unk.recipientEmail));
    const unkRes = await send(unkBody, signedHeaders(unkBody));
    check("unknown EMAIL_PROVIDER -> 502 email_failed, nothing sent", unkRes.status === 502 && sentTo(unk.recipientEmail).length === 0, `got ${unkRes.status} ${JSON.stringify(unkRes.json)}`);
  }
}

try {
  await main();
} catch (err) {
  check("script error", false, err instanceof Error ? err.message : String(err));
} finally {
  if (RESEND_MODE) {
    // Always restore the mailpit configuration, whatever happened above.
    const restored = await setProvider();
    const provider = compose(["exec", "-T", "n8n", "printenv", "EMAIL_PROVIDER"]).stdout.trim();
    check("stack restored to EMAIL_PROVIDER=mailpit and healthy", restored && provider === "mailpit", `provider=${provider}`);
    rmSync(OVERRIDE_FILE, { force: true });
    fakeServer?.close();
  }
  // Remove this run's seeded rows (users/tools/requests/loans/events/reminderLogs/failures); demo data is untouched.
  try { convexRun("devSeed:purgeSeedData", { scope: "smoke" }); } catch (err) {
    check("smoke cleanup", false, err instanceof Error ? err.message : String(err));
  }
}

const width = Math.max(...rows.map((r) => r.name.length));
console.log("\nn8n smoke test");
console.log("=".repeat(width + 12));
for (const r of rows) console.log(`${r.ok ? "PASS" : "FAIL"}  ${r.name.padEnd(width)}${r.ok || !r.detail ? "" : `  <- ${r.detail}`}`);
const failed = rows.filter((r) => !r.ok).length;
console.log("=".repeat(width + 12));
console.log(`${rows.length - failed}/${rows.length} passed`);
process.exit(failed ? 1 : 0);
