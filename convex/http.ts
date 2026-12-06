import { httpRouter } from "convex/server";
import { httpAction } from "./_generated/server";
import type { ActionCtx } from "./_generated/server";
import { internal } from "./_generated/api";
import { appConfig } from "../config/app.config";
import { SIGNATURE_HEADER, TIMESTAMP_HEADER, verify } from "./lib/hmac";
import { getOptionalSecret } from "./lib/secrets";
import { isValidDateString } from "./lib/validation";

const http = httpRouter();

function json(status: number, data: unknown): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

type Obj = Record<string, unknown>;
type Parsed<T> = { ok: true; value: T } | { ok: false };

const isObj = (x: unknown): x is Obj => typeof x === "object" && x !== null && !Array.isArray(x);
const str = (x: unknown, max = 500): x is string => typeof x === "string" && x.length > 0 && x.length <= max;
const optStr = (x: unknown, max = 1000): x is string | undefined =>
  x === undefined || (typeof x === "string" && x.length <= max);
const resultStatus = (x: unknown): x is "sent" | "failed" => x === "sent" || x === "failed";

/**
 * Verifies the n8n signature over the RAW body BEFORE any JSON parsing, then parses and validates.
 * 500 (generic) if N8N_API_SECRET is unset, 401 bad/missing/stale signature, 400 invalid payload.
 */
async function handleSigned<T>(
  request: Request,
  parse: (body: unknown) => Parsed<T>,
  run: (value: T) => Promise<Response>,
): Promise<Response> {
  const secret = getOptionalSecret("N8N_API_SECRET");
  if (!secret) return json(500, { error: "Server misconfigured." });
  const raw = await request.text();
  const ok = await verify(
    secret,
    request.headers.get(TIMESTAMP_HEADER),
    raw,
    request.headers.get(SIGNATURE_HEADER),
    Math.floor(Date.now() / 1000),
    appConfig.webhook.signatureToleranceSeconds,
  );
  if (!ok) return json(401, { error: "Invalid signature." });
  let body: unknown;
  try {
    body = JSON.parse(raw);
  } catch {
    return json(400, { error: "Invalid JSON." });
  }
  const parsed = parse(body);
  if (!parsed.ok) return json(400, { error: "Invalid payload." });
  return await run(parsed.value);
}

function route<T>(
  path: string,
  parse: (body: unknown) => Parsed<T>,
  run: (ctx: ActionCtx, value: T) => Promise<Response>,
) {
  http.route({
    path,
    method: "POST",
    handler: httpAction(async (ctx, request) => handleSigned(request, parse, (v) => run(ctx, v))),
  });
}

route(
  "/automation/events/claim",
  (b): Parsed<{ eventId: string }> =>
    isObj(b) && str(b.eventId, 100) ? { ok: true, value: { eventId: b.eventId } } : { ok: false },
  async (ctx, { eventId }) => {
    const r = await ctx.runMutation(internal.automation.claimEvent, { eventId });
    return r.found ? json(200, r.claimed ? { claimed: true } : { claimed: false, reason: r.reason }) : json(404, { error: "Unknown event." });
  },
);

route(
  "/automation/events/result",
  (b): Parsed<{ eventId: string; status: "sent" | "failed"; error?: string }> =>
    isObj(b) && str(b.eventId, 100) && resultStatus(b.status) && optStr(b.error)
      ? { ok: true, value: { eventId: b.eventId, status: b.status, error: b.error } }
      : { ok: false },
  async (ctx, value) => {
    const r = await ctx.runMutation(internal.automation.recordEventResult, value);
    return r.found ? json(200, { ok: true }) : json(404, { error: "Unknown event." });
  },
);

route(
  "/automation/reminders/overdue",
  (b): Parsed<Record<string, never>> => (isObj(b) ? { ok: true, value: {} } : { ok: false }),
  async (ctx) => json(200, { loans: await ctx.runQuery(internal.automation.overdueLoans, {}) }),
);

route(
  "/automation/reminders/claim",
  (b): Parsed<{ loanId: string; dueDate: string }> =>
    isObj(b) && str(b.loanId, 100) && typeof b.dueDate === "string" && isValidDateString(b.dueDate)
      ? { ok: true, value: { loanId: b.loanId, dueDate: b.dueDate } }
      : { ok: false },
  async (ctx, value) => json(200, await ctx.runMutation(internal.automation.claimReminder, value)),
);

route(
  "/automation/reminders/result",
  (b): Parsed<{ idempotencyKey: string; status: "sent" | "failed"; error?: string }> =>
    isObj(b) && str(b.idempotencyKey, 200) && resultStatus(b.status) && optStr(b.error)
      ? { ok: true, value: { idempotencyKey: b.idempotencyKey, status: b.status, error: b.error } }
      : { ok: false },
  async (ctx, value) => {
    const r = await ctx.runMutation(internal.automation.recordReminderResult, value);
    return r.found ? json(200, { ok: true }) : json(404, { error: "Unknown reminder." });
  },
);

route(
  "/automation/failures",
  (
    b,
  ): Parsed<{
    executionId: string;
    workflowName: string;
    failedAt: number;
    errorSummary: string;
    retryOf?: string;
    lastNodeExecuted?: string;
    eventId?: string;
  }> => {
    if (!isObj(b)) return { ok: false };
    const failedAt = typeof b.failedAt === "number" ? b.failedAt : typeof b.failedAt === "string" ? Date.parse(b.failedAt) : NaN;
    if (
      !str(b.executionId, 200) ||
      !str(b.workflowName, 200) ||
      !Number.isFinite(failedAt) ||
      typeof b.errorSummary !== "string" ||
      !optStr(b.retryOf, 200) ||
      !optStr(b.lastNodeExecuted, 200) ||
      !optStr(b.eventId, 100)
    ) {
      return { ok: false };
    }
    return {
      ok: true,
      value: {
        executionId: b.executionId,
        workflowName: b.workflowName,
        failedAt,
        errorSummary: b.errorSummary,
        retryOf: b.retryOf,
        lastNodeExecuted: b.lastNodeExecuted,
        eventId: b.eventId,
      },
    };
  },
  async (ctx, value) => {
    const r = await ctx.runMutation(internal.automation.recordFailure, value);
    return json(200, { ok: true, duplicate: r.duplicate });
  },
);

export default http;
