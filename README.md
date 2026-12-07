# LendLoop

A neighborhood tool-lending platform. Neighbors list tools they own, others request to borrow them for a date range, lenders approve or decline, loans are tracked through return, and automated email notifications and overdue reminders run through n8n.

## Contents

1. [Project overview](#1-project-overview)
2. [Architecture](#2-architecture)
3. [Technology stack](#3-technology-stack)
4. [Repository structure](#4-repository-structure)
5. [Local setup](#5-local-setup)
6. [Clerk setup](#6-clerk-setup)
7. [Convex setup](#7-convex-setup)
8. [n8n Docker setup](#8-n8n-docker-setup)
9. [Environment variables](#9-environment-variables)
10. [Workflow import and configuration](#10-workflow-import-and-configuration)
11. [Admin bootstrap](#11-admin-bootstrap)
12. [Testing](#12-testing)
13. [Security decisions](#13-security-decisions)
14. [Data minimization](#14-data-minimization)
15. [Production improvements](#15-production-improvements)

Also: [Demo data and photo credits](#demo-data-and-photo-credits), [Troubleshooting](#troubleshooting), [Known limitations](#known-limitations).

## 1. Project overview

- **Public catalogue**: anyone can browse tools (name, category, availability, photo). No owner information is shown to the public.
- **Members** (Clerk sign-in) manage their own listings (with an optional photo), request tools, approve or decline requests on their own tools, and mark loans returned.
- **Loans** prevent overlapping bookings. Dates are `YYYY-MM-DD`; the end date is exclusive and is the return due date. A loan is overdue when it is active and its end date is before today (UTC).
- **Trusted Lender** badge, set by admins.
- **Admin dashboard** (`/admin`): listings, loans, lenders (Trusted Lender toggle) and an Automation tab with failed or pending outbox events (with Replay) and n8n failures.
- **Automation (n8n)**: three workflows send request notifications, send daily overdue reminders and report failures back to the app.
- **Automation activity**: each loan page shows recent notification and reminder activity ("Reminder sent 2 days ago"). My Requests and Incoming Requests show a subtle notification status.

## 2. Architecture

Convex is the source of truth and the only place business rules and authorization live. n8n never touches the database: it only calls signed HTTP endpoints exposed by Convex.

```mermaid
flowchart LR
  B[Browser<br/>Next.js + Clerk] -- Clerk JWT --> C[(Convex<br/>queries / mutations)]
  C -- "mutation: request created/approved/declined<br/>inserts automationEvents row (outbox)" --> O[Outbox]
  O -- "deliver action<br/>HMAC(N8N_WEBHOOK_SECRET)" --> W[n8n webhook<br/>Workflow A]
  W -- "claim + result<br/>HMAC(N8N_API_SECRET)" --> H[Convex HTTP actions<br/>/automation/*]
  W -- email --> M[Mailpit or Resend]
  S[n8n schedule 09:00 UTC<br/>Workflow B] -- "overdue / claim / result<br/>HMAC(N8N_API_SECRET)" --> H
  E[n8n Error Trigger<br/>Workflow C] -- "failures<br/>HMAC(N8N_API_SECRET)" --> H
  H --> C
```

Request flow in words:

1. A user creates a request (`requests.create`). In the same mutation Convex writes the request and an outbox row (`automationEvents`, status `pending`) and schedules `automation.deliver`.
2. `deliver` signs the minimized payload with `N8N_WEBHOOK_SECRET` and POSTs it to the n8n webhook. 2xx marks it delivered; anything else counts an attempt and retries with exponential backoff (max 5 attempts), then marks it `failed` (visible and replayable in Admin > Automation). A cron re-drives due and stuck events every 5 minutes.
3. n8n (Workflow A) verifies the signature and timestamp over the exact raw body, then calls `/automation/events/claim` (signed with `N8N_API_SECRET`). Claims are leases: a sent event is never sent again, an in-flight one is not claimed twice, and a crashed or failed run can be claimed again later.
4. n8n sends the email and calls `/automation/events/result` (`sent` or `failed`). Convex records the outcome, which feeds the activity panel.
5. Overdue reminders (Workflow B) fetch overdue loans, claim a reminder per loan and due date (idempotency key `overdue:{loanId}:{dueDate}`), email, and report the result. Workflow C reports any unhandled n8n failure to `/automation/failures`.

## 3. Technology stack

Versions are the ones installed and tested (see `package.json` and `pnpm-lock.yaml`).

| Area | Choice |
| --- | --- |
| Frontend | Next.js 16.5.0 (App Router, `proxy.ts`), React 19.3.1, Tailwind CSS 4.3.5 |
| Language | TypeScript 6.0.3 (strict, pinned) |
| Auth | Clerk (`@clerk/nextjs` 7.10.13) |
| Backend | Convex 1.51.1, local deployment in development |
| Automation | n8n 3.4.4 (Docker), Mailpit v1.34.1 for local mail, Resend for production mail |
| Tests | Vitest 5.1.2 + convex-test 0.0.75 |
| Package manager | pnpm 11.3.0 |

## 4. Repository structure

```text
app/                    Next.js routes: public (/, sign-in, sign-up) and members under (app)/
components/             UI by area (dashboard, tools, requests) and a small kit in ui/
config/app.config.ts    Committed, typed, non-secret config shared by Next and Convex
convex/                 Backend: schema, auth, tools, requests, loans, admin, users
  lib/                  auth, permissions, validation, hmac, outbox, secrets, activity helpers
  http.ts               Signed endpoints called by n8n (/automation/*)
  automation.ts         Outbox delivery, retry/backoff, claims, reminder logs, failures
  crons.ts              Outbox re-drive (5 min) and orphan photo cleanup (daily)
  maintenance.ts        Orphan photo cleanup
  devSeed.ts            Internal-only demo/smoke helpers (seed:demo, seed:clean)
  *.test.ts             Unit and integration tests
lib/                    Client helpers (labels, dates, env, activity display)
n8n/                    README, workflows/*.json, credentials/mailpit-smtp.json
scripts/                smoke-n8n.ts, seed-demo-photos.ts, demo-photos/ (images + CREDITS.md)
docker-compose.yml      n8n + Mailpit (loopback-only ports)
docker-compose.prod.yml Production override (Resend, no Mailpit)
proxy.ts                Route protection (defense in depth only)
```

## 5. Local setup

Prerequisites: Node 22.6+ (the scripts use `--experimental-strip-types`), pnpm, Docker.

```bash
pnpm install
cp .env.example .env.local          # fill the two Clerk keys (section 6)
cp n8n/.env.example n8n/.env        # fill with `openssl rand -hex 32` values (section 9)

pnpm dev:convex                     # terminal 1: local Convex backend (127.0.0.1:3210 / 3211)
pnpm dev                            # terminal 2: Next.js at http://localhost:3000
docker compose up -d                # terminal 3: n8n (5678) + Mailpit (8025)
```

Then set the Convex env vars (section 7), import and publish the workflows (section 10) and optionally `pnpm seed:demo`.

## 6. Clerk setup

1. Create an application at [clerk.com](https://clerk.com). Copy the publishable key and secret key into `.env.local` (`NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`, `CLERK_SECRET_KEY`). `.env.local` is git-ignored.
2. In the Clerk Dashboard go to JWT templates and create a template named exactly **`convex`** with these claims:

   ```json
   {
     "aud": "convex",
     "email": "{{user.primary_email_address}}",
     "email_verified": "{{user.email_verified}}",
     "name": "{{user.full_name}}"
   }
   ```

   > **WARNING: the `aud` claim is required.** Without `"aud": "convex"` the token is rejected and Convex reports **"No auth provider found matching the given token"**. The app then shows "We couldn't verify your session with the server".

3. Set the **issuer** in `config/app.config.ts` (`clerk.jwtIssuerDomain`) to your Clerk Frontend API URL (shown in the Clerk dashboard and as the template's issuer, for example `https://your-app-1234.clerk.accounts.dev`). `applicationID` stays `"convex"`. `convex/auth.config.ts` reads both from this file, so edit the config and let `pnpm dev:convex` push it.
4. Sign-in and sign-up URLs (`/sign-in`, `/sign-up`) are also in `config/app.config.ts`.

The app only trusts identity from the verified token; roles are never taken from the client.

## 7. Convex setup

Development uses a **local deployment** (no Convex account needed). `pnpm dev:convex` runs `CONVEX_AGENT_MODE=anonymous convex dev`, which writes `CONVEX_DEPLOYMENT` and `NEXT_PUBLIC_CONVEX_URL` into `.env.local`. API: `http://127.0.0.1:3210`, HTTP actions: `http://127.0.0.1:3211`.

Set the secrets as Convex environment variables (prefix each with `CONVEX_AGENT_MODE=anonymous` for the local deployment):

```bash
CONVEX_AGENT_MODE=anonymous npx convex env set ADMIN_EMAILS "you@example.com"
CONVEX_AGENT_MODE=anonymous npx convex env set N8N_WEBHOOK_SECRET "<same value as n8n/.env>"
CONVEX_AGENT_MODE=anonymous npx convex env set N8N_API_SECRET "<same value as n8n/.env>"
```

For a hosted deployment see [DEPLOY.md](DEPLOY.md). URLs live in `config/app.config.ts` under `environments.local` and `environments.production`; Convex functions pick the environment from the deployment's built-in `CONVEX_SITE_URL` (`http://127.0.0.1`/`localhost` = local, anything else = production; see `config/environment.ts`). The browser uses `NEXT_PUBLIC_CONVEX_URL` (written by `convex dev` locally and by `npx convex deploy --cmd 'pnpm build'` on Vercel; tooling-managed, not a secret), falling back to the local URL.

## 8. n8n Docker setup

```bash
docker compose up -d
docker compose ps            # n8n and mailpit should be healthy
```

- n8n: http://localhost:5678 (pinned `n8nio/n8n:3.4.4`). Mailpit UI: http://localhost:8025.
- All ports are bound to `127.0.0.1` on purpose (see [Security decisions](#13-security-decisions)).
- n8n reaches Convex at `http://host.docker.internal:3211`; Convex reaches n8n at `http://localhost:5678`.
- Non-secret n8n settings are inline in `docker-compose.yml`; secrets come from `n8n/.env`.

Full details (including Resend for production): [n8n/README.md](n8n/README.md).

## 9. Environment variables

**Environment variables hold only keys and secrets. Everything else lives in the committed, typed `config/app.config.ts`** (Clerk URLs and issuer, Convex and n8n URLs, signature tolerance, retry and backoff settings, reminder time, photo limits). Code never reads `process.env` directly except through `convex/lib/secrets.ts` and `convex/lib/runtime.ts` (Convex) and `lib/env.ts` (Next), enforced by an ESLint rule.

| Variable | Where | Purpose |
| --- | --- | --- |
| `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` | `.env.local` | Clerk publishable key |
| `CLERK_SECRET_KEY` | `.env.local` | Clerk secret key (server only) |
| `CONVEX_DEPLOYMENT`, `NEXT_PUBLIC_CONVEX_URL` | `.env.local` / Vercel build | Written by the Convex CLI (`convex dev` / `convex deploy`); read only in `lib/env.ts`, falls back to config |
| `ADMIN_EMAILS` | Convex env | Comma-separated admin allowlist (sensitive) |
| `N8N_WEBHOOK_SECRET` | Convex env and `n8n/.env` | Convex to n8n signing |
| `N8N_API_SECRET` | Convex env and `n8n/.env` | n8n to Convex signing (a different value) |
| `N8N_ENCRYPTION_KEY` | `n8n/.env` | Encrypts credentials in the n8n volume; never change after first start |
| `RESEND_API_KEY` | `n8n/.env` | Only for `EMAIL_PROVIDER=resend` |

Generate each secret with `openssl rand -hex 32`. Only `.env.example` files with empty values are committed.

## 10. Workflow import and configuration

The three workflows are exported in `n8n/workflows/` (no secrets; they read `$env`):

- `request-notifications.json` (Workflow A): webhook, verify, claim, email, report.
- `overdue-reminders.json` (Workflow B): daily 09:00 UTC plus a manual trigger.
- `error-handler.json` (Workflow C): set as the error workflow of A and B.

Import, credential setup and activation are scripted with the n8n CLI; the exact commands are in [n8n/README.md](n8n/README.md#3-import-credential-activate-cli-no-ui-needed). Re-importing is safe (matched by workflow id). The mail credential must be named `LendLoop Mailpit SMTP`.

Test it:

1. Create a request as one user for a tool owned by another. The lender gets a notification email in Mailpit (http://localhost:8025) and the loan or request pages show the status.
2. Overdue reminders: run the schedule, or headlessly `docker compose exec -T -e N8N_RUNNERS_BROKER_PORT=5680 n8n n8n execute --id=lendloopOverdue1`. Running it twice sends one reminder.
3. Failures: break a workflow and see it under Admin > Automation. Failed outbox events have a Replay button.
4. Or run the whole suite of checks: `pnpm smoke:n8n`.

Deploying to production (Vercel + Convex Cloud + Railway n8n): **[DEPLOY.md](DEPLOY.md)**. Seeding production: `pnpm seed:demo --prod --yes` / `pnpm seed:clean --prod --yes`.

## 11. Admin bootstrap

1. Put your email in the Convex env var `ADMIN_EMAILS` (comma-separated).
2. Sign in with that email address. A user becomes `admin` only when the Clerk token has `email_verified: true` **and** the email is in the allowlist. This happens on first sign-in (`users.ensureUser`).
3. Admin is only ever promoted from this allowlist; no mutation lets a user change their own role. If you add an email later, sign in again.

## 12. Testing

```bash
pnpm typecheck && pnpm lint && pnpm test && pnpm build
```

- **143 automated tests** in 15 files (Vitest + convex-test): business rules and dates, authorization (anonymous, ownership, RBAC), overlap and loans, visibility and data minimization, photos, HMAC (valid, tampered, stale, malformed), signed HTTP endpoints (401 with no writes, claims, leases, idempotent reminders, failure dedupe), outbox delivery (retry/backoff/failure/replay), loan activity, notification status and orphan cleanup.
- **Smoke tests** against the live stack (`convex dev` and docker running):
  - `pnpm smoke:n8n` (mailpit mode, 22 checks): signature and payload checks on the live webhook, one email per event, duplicate suppression, Convex to n8n delivery, overdue reminder idempotency, error handler recording a failure.
  - `pnpm smoke:n8n:resend` (32 checks, including the EMAIL_REDIRECT_TO assertion): the same flows with `EMAIL_PROVIDER=resend` against a fake Resend API; it always restores the mailpit configuration.
- **Demo data**: `pnpm seed:demo` creates 6 neighbors, 15 tools with photos, loans (upcoming, in progress, overdue) and a pending request; it is idempotent. `pnpm seed:clean` removes all seeded rows and photos and never touches real users (those whose Clerk id does not start with `seed_`).
- There are no automated UI tests (see limitations).

## 13. Security decisions

- **Server-side RBAC**: every Convex function checks identity and permission itself (`requireUser`, `requireAdmin`, `requireToolOwner`, `requireLoanParticipant`, ...). The UI hides actions for convenience only.
- **Identity from the Clerk JWT only**: functions never accept a user id, role or owner id as authority from arguments.
- **HMAC in both directions**: `HMAC-SHA256(secret, timestamp + "." + rawBody)` with `X-LendLoop-Timestamp` and `X-LendLoop-Signature: sha256=<hex>`. Convex to n8n uses `N8N_WEBHOOK_SECRET`; n8n to Convex uses `N8N_API_SECRET`. Two **separate secrets**.
- **Constant-time comparison** of signatures and a **timestamp tolerance** of 300 s (stale and future timestamps rejected).
- **Raw-body verification**: signatures are checked over the exact bytes received, before JSON parsing, on both sides.
- **Unsigned or invalid requests** get 401 and nothing is written. Convex HTTP handlers call internal functions only.
- **Internal-only functions**: delivery, claims, reminders, failures, seeding and cleanup are `internal*` and not callable from clients.
- **Loopback-only ports**: n8n, Mailpit and SMTP bind to `127.0.0.1`. A fresh n8n has no owner; exposing it would let the first visitor claim it and read `$env` secrets.
- **No secrets in exports or the repo**: workflows reference `$env` and credentials by name; `.env*` is git-ignored except `.env.example`.
- **Claim lease and at-least-once delivery**: claims are leases (600 s) and dedupe on success. An event is never sent after n8n reported it sent, and a failed or crashed run can be retried. In the narrow window where an email was sent but the result write failed, a retry can send a duplicate. This is deliberate: a lost notification is worse than a rare duplicate.
- **Uploads**: type and size are validated server-side, and a photo can be attached to only one tool.

## 14. Data minimization

- **Public catalogue** (`tools.listPublic`) returns only `name`, `category`, `available`, `photoUrl` plus the tool id: no owner, no storage id, no description or condition.
- **Webhook payloads** contain only the recipient email and name, the tool name, and the request id and dates. The overdue endpoint returns only loan id, due date, borrower email and name, and tool name.
- **No emails to non-admins**: members see other users by name (and the Trusted Lender flag) only.
- **Activity and notification status** expose only kind, status, time and attempt count: no payloads and no addresses.
- Failure records keep a truncated error summary, never request bodies.

## 15. Production improvements

This is an MVP. Before real use, consider:

- **Rate limiting**: limit request creation, uploads and sign-ups per user and per IP (Convex rate-limiter component or a gateway), and the n8n webhook at the edge.
- **Monitoring**: alert on failed outbox events, `automationFailures`, cron lag and webhook latency; ship n8n and Convex logs to a log service; add a health check for n8n.
- **Backups**: Convex snapshot export on a schedule (including file storage); back up the n8n Postgres database and `N8N_ENCRYPTION_KEY` separately. Test restores.
- **Secret rotation**: a documented procedure to rotate `N8N_WEBHOOK_SECRET` and `N8N_API_SECRET` (accept old and new during a short overlap), the Clerk keys and `RESEND_API_KEY`. Moving secrets to a secret manager.
- **Email provider**: production mail uses Resend (`EMAIL_PROVIDER=resend`, `docker-compose.prod.yml`): verify the sending domain (SPF, DKIM), handle bounces and complaints, add unsubscribe or preference handling if needed. See [n8n/README.md](n8n/README.md#going-to-production-with-resend).
- **Abuse prevention**: email verification before requesting, per-user caps on pending requests and listings, report or block tools, and admin moderation tools.
- **Data retention**: expire old automation events, reminder logs and returned loans; define deletion on account removal; keep only the metadata needed.
- **Reliable webhook delivery and replay protection**: the outbox already gives retries, backoff and replay. A nonce store (reject a repeated signature inside the tolerance window) is a future improvement; today replay protection is the timestamp tolerance plus claim idempotency by event id.
- **n8n deployment and scaling**: run n8n in queue mode with workers and Redis, use Postgres instead of SQLite, put it behind TLS and authentication (reverse proxy, owner account created immediately), pin the image version, and keep Mailpit out of production.
- **Timezone handling**: dates are plain `YYYY-MM-DD` strings and "today" is UTC, so a date picker near midnight can disagree with the user's local day. Store a per-community timezone and compute "today", overdue and the reminder time from it.

## Demo data and photo credits

`pnpm seed:demo` also uploads one photo per demo tool from `scripts/demo-photos/`. All 15 photos are freely licensed images from Wikimedia Commons (CC0, public domain, CC BY, CC BY-SA); sources, authors and licenses are listed in [scripts/demo-photos/CREDITS.md](scripts/demo-photos/CREDITS.md).

## Troubleshooting

- **"No auth provider found matching the given token"**: the Clerk JWT template `convex` is missing the `aud: "convex"` claim, or `jwtIssuerDomain` in `config/app.config.ts` does not match your Clerk instance. Fix the template or config, then sign out and in.
- **Port 3210 error ("local backend still running")**: a previous `convex dev` process is still alive. Find it with `lsof -i :3210` and stop it, or close the old terminal, then run `pnpm dev:convex` again. Do not run two at once.
- **401 from n8n or Convex**: the secrets differ between Convex (`npx convex env list`) and `n8n/.env`, or clock skew exceeds 300 s between host, container and Convex. After editing `n8n/.env`, recreate the container: `docker compose up -d --force-recreate n8n`. Compare `date` with `docker compose exec n8n date`.
- **Webhook 404 or workflows missing**: re-import and publish, then restart n8n. Re-importing is safe:

  ```bash
  n8n() { docker compose exec -T n8n n8n "$@"; }
  n8n import:credentials --input=/import/credentials/mailpit-smtp.json
  n8n import:workflow --separate --input=/import/workflows
  n8n publish:workflow --id=lendloopErrorHdl
  n8n publish:workflow --id=lendloopRequests
  n8n publish:workflow --id=lendloopOverdue1
  docker compose restart n8n
  ```

- **No email arrives**: check Mailpit (http://localhost:8025), that the `LendLoop Mailpit SMTP` credential exists, and Admin > Automation for failed events (Replay). More cases are in [n8n/README.md](n8n/README.md#troubleshooting).
- **"We couldn't verify your session with the server"**: Convex rejected the token. See the `aud` item above.
- **Orphan photo still in storage**: uploads that were never attached are removed by the daily cleanup after 24 hours.

## Known limitations

- Dates and "today" are **UTC-based**; local-midnight edge cases are possible.
- An **orphan upload is kept** until the daily cleanup runs (files older than 24 hours that no tool references).
- The `409 in_progress` branch of the claim endpoint (another run holds a fresh claim) is covered by unit tests but **not tested live** against n8n.
- **No automated UI tests**; the UI was checked manually.
- Replay protection relies on timestamp tolerance and idempotent claims; there is no nonce store.
- n8n runs single-node with SQLite in this repo; production scaling is described, not implemented.
- Email delivery is at-least-once (see the claim lease note).
- **Browse search is client-side.** The search box filters the authorized `tools.list` result in the browser by name. That is fine at MVP scale; a large catalogue would need a server search index and pagination.
- A member's display name comes from their Clerk name, falling back to "Neighbor" (never the email). Setting a name on the Profile page (`users.updateProfile`) wins over the Clerk claim from then on.
