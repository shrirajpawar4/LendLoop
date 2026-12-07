# LendLoop automation (n8n + Mailpit)

n8n sends the request-notification emails and the daily overdue reminders. Convex stays the source of truth: it signs and delivers outbox events to n8n, and n8n signs every call back into Convex. By default mail goes to Mailpit (a local SMTP sink), never to real inboxes. Set `EMAIL_PROVIDER=resend` (see "Going to production with Resend") to send real mail.

Pinned versions: `n8nio/n8n:3.4.4`, `axllent/mailpit:v1.34.1` (see `docker-compose.yml`).

## Layout

| Path | What |
| --- | --- |
| `docker-compose.yml` (repo root) | `n8n` (5678) and `mailpit` (SMTP 1025, UI 8025); `EMAIL_PROVIDER=mailpit` |
| `docker-compose.prod.yml` | production override: `EMAIL_PROVIDER=resend`, no Mailpit |
| `n8n/.env` | gitignored secrets; copy `n8n/.env.example` |
| `n8n/Dockerfile`, `n8n/docker-entrypoint-lendloop.sh` | Railway-ready image: imports + publishes the workflows on every start (see `railway.md`) |
| `n8n/workflows/*.json` | importable workflows, no secrets (secrets come from `$env`) |
| `n8n/credentials/mailpit-smtp.json` | SMTP credential for Mailpit (host `mailpit`, port 1025, no auth, no TLS), no secrets |
| `scripts/smoke-n8n.ts` | end-to-end smoke test (`pnpm smoke:n8n`) |

Workflows:

- `request-notifications.json`: webhook `POST /webhook/lendloop-requests` (matches `appConfig.n8n.webhookUrl`). Verifies the HMAC over the exact raw body and the timestamp (401), validates the payload (400), claims the event in Convex (200 `{duplicate:true}` if already sent, 409 if another run holds the claim), sends the email, reports the result to Convex (200, or 502 if the email failed).
- `overdue-reminders.json`: daily 09:00 UTC schedule plus a Manual Trigger. Fetches overdue loans, claims each reminder, emails the borrower, reports sent/failed.
- `error-handler.json`: set as the `errorWorkflow` of both workflows above. Reports unhandled failures to Convex (`/automation/failures`), shown in Admin > Automation.

## 1. Secrets

`n8n/.env` must contain the same values as the Convex env vars of the same name:

```bash
cp n8n/.env.example n8n/.env      # skip if it already exists
# fill with `openssl rand -hex 32` each, then set the same two in Convex:
npx convex env set N8N_WEBHOOK_SECRET <value>   # Convex -> n8n signing
npx convex env set N8N_API_SECRET <value>       # n8n -> Convex signing (a different value)
```

(Local deployment: prefix with `CONVEX_AGENT_MODE=anonymous`.) `N8N_ENCRYPTION_KEY` encrypts credentials stored in the n8n volume; do not change it after the first start.

## 2. Start the stack

```bash
docker compose up -d
docker compose ps        # both services should be "healthy"
```

All published ports (5678, 8025, 1025) are bound to `127.0.0.1` on purpose: n8n has no owner until someone creates one (the first visitor could claim it and read `$env` secrets through a Code node), and Mailpit shows all mail. If you ever expose n8n beyond this machine, create the owner account immediately after the first `docker compose up`. Production must put n8n behind authentication and TLS (reverse proxy), and must not use Mailpit.

n8n reaches Convex's HTTP actions at `http://host.docker.internal:3211` (inline `CONVEX_SITE_URL`); Convex reaches n8n at `http://localhost:5678`.

## 3. Import, credential, activate (CLI, no UI needed)

The workflow and credential folders are mounted read-only at `/import` in the container.

```bash
n8n() { docker compose exec -T n8n n8n "$@"; }

n8n import:credentials --input=/import/credentials/mailpit-smtp.json
n8n import:workflow --separate --input=/import/workflows

n8n publish:workflow --id=lendloopErrorHdl
n8n publish:workflow --id=lendloopRequests
n8n publish:workflow --id=lendloopOverdue1

docker compose restart n8n    # makes sure the webhook is registered
```

(`update:workflow --active=true` also exists in 3.4.4 but is deprecated in favour of `publish:workflow`.) The SMTP credential is called exactly **`LendLoop Mailpit SMTP`**; the workflows reference it by that name. Re-running the import is safe (workflows are matched by id and overwritten).

Manual alternative: in the editor, Credentials > Create > SMTP, name `LendLoop Mailpit SMTP`, host `mailpit`, port `1025`, user/password empty, SSL/TLS off.

### First-run owner setup (only needed to open the editor UI)

Open http://localhost:5678 and create the owner account. The CLI steps above work without it. This step is manual; the password is yours and is not stored in the repo.

## Email provider flag

Both workflows build the email once (to, subject, text, optional html), then an **Email Provider** switch node branches on `$env.EMAIL_PROVIDER`:

| Value | Path |
| --- | --- |
| `mailpit` (default in `docker-compose.yml`) | SMTP Send Email node, credential `LendLoop Mailpit SMTP` |
| `resend` | HTTP Request `POST {{RESEND_API_BASE}}/emails`, `Authorization: Bearer {{RESEND_API_KEY}}`, JSON `{from, to:[..], subject, text, html}`. A 2xx counts as sent; anything else follows the failure path (result `failed`; 502 for request notifications) |
| anything else / unset | fails loudly through the same failure path |

`EMAIL_PROVIDER`, `EMAIL_FROM`, `RESEND_API_BASE` and `EMAIL_REDIRECT_TO` are non-secret and inline in the compose files. Only `RESEND_API_KEY` is a secret (`n8n/.env`, never in workflow JSON).

## Demo email redirect (`EMAIL_REDIRECT_TO`)

Non-secret setting, empty by default (compose files). When set, both workflows send every email (either provider) to that address instead of the real recipient; the subject becomes `[demo -> original@recipient] <subject>` and the body starts with `Demo mode: this email was originally addressed to <original>.`. When empty or unset nothing changes. Use it on demo deployments that send with `onboarding@resend.dev`, which only delivers to the Resend account owner. `pnpm smoke:n8n:resend` asserts the redirect.

## Deploying n8n to Railway

See [railway.md](railway.md) (Dockerfile in this folder, volume, env table). Build locally with `docker build -t lendloop-n8n n8n`.

## Going to production with Resend

1. In Resend, add and verify your sending domain (DNS records), then create an API key.
2. Put the key in `n8n/.env` as `RESEND_API_KEY=...` (gitignored).
3. Edit `EMAIL_FROM` in `docker-compose.prod.yml` to an address on the verified domain, e.g. `LendLoop <notifications@mail.example.com>`. Until a domain is verified, `onboarding@resend.dev` works but only delivers to the Resend account owner's own address.
4. Start with the override (Mailpit is not started): `docker compose -f docker-compose.yml -f docker-compose.prod.yml up -d --force-recreate n8n`.
5. Import/publish the workflows (section 3, the Mailpit SMTP credential is unused in resend mode) and restart n8n. Production n8n must also sit behind authentication and TLS.
6. Verify: `docker compose exec -T n8n printenv EMAIL_PROVIDER` prints `resend`, trigger a borrow request, and check the Resend dashboard Logs. To go back: `docker compose up -d --force-recreate n8n`.

## 4. View mail

http://localhost:8025 (Mailpit UI). API: `http://localhost:8025/api/v1/messages`.

## 5. Smoke test

```bash
pnpm smoke:n8n          # mailpit provider
pnpm smoke:n8n resend   # resend provider against a local fake Resend API (also: pnpm smoke:n8n:resend)
```

Resend mode starts a fake Resend API on a free host port, recreates the n8n container with a temporary compose override (`EMAIL_PROVIDER=resend`, `RESEND_API_BASE` pointing at the fake, a dummy key; no real key needed), runs the same flows plus a Resend-500 and an unknown-provider check, and always restores the mailpit configuration afterwards. The fake listens on all interfaces for the duration of the run.

Needs `npx convex dev` (local) and the stack above. It reads secrets only from `n8n/.env`, creates test data through the internal-only `convex/devSeed.ts`, and prints a PASS/FAIL table (exit code 1 on any failure). It checks: bad/missing/tampered/stale/future signatures give 401, invalid payload gives 400, a valid event gives 200 and exactly one email, a repeat gives `duplicate:true` and no second email, Convex -> n8n delivery end to end, the overdue workflow run twice yields exactly one `reminderLog` and one email, and an unknown event id makes the workflow fail and the error handler record an `automationFailures` row The script removes its own seeded rows (and the failure row) at the end via `devSeed:purgeSeedData` (scope `smoke`).

The overdue workflow is run headlessly with the n8n CLI:

```bash
docker compose exec -T -e N8N_RUNNERS_BROKER_PORT=5680 n8n n8n execute --id=lendloopOverdue1
```

`N8N_RUNNERS_BROKER_PORT` avoids a clash with the running server's task-runner broker (5679). The CLI starts the Manual Trigger. You can also click "Execute workflow" in the editor.

Replaying events that failed while n8n was down (CLI equivalent of the admin Replay button): `CONVEX_AGENT_MODE=anonymous npx convex run devSeed:replayFailedEvents`.

## Signing contract

`signature = hex(HMAC_SHA256(secret, timestamp + "." + rawBody))`, headers `X-LendLoop-Timestamp` (unix seconds), `X-LendLoop-Signature: sha256=<hex>`, tolerance 300 s. Convex -> n8n uses `N8N_WEBHOOK_SECRET`; n8n -> Convex uses `N8N_API_SECRET`.

- The Webhook node has **Raw Body** on. In n8n 3.4.4 the exact request bytes are the binary property `data` of the item, read in the Code node with `await this.helpers.getBinaryDataBuffer(0, 'data')` (verified byte-exact with quotes, non-ASCII and odd whitespace). `$json.body` is the parsed object and must not be used for signing.
- Outbound calls build the body string once (`JSON.stringify`) in a Code node, sign it, and the HTTP Request node sends that same string in raw mode with `Content-Type: application/json`.
- Code nodes need `NODE_FUNCTION_ALLOW_BUILTIN=crypto` and `N8N_BLOCK_ENV_ACCESS_IN_NODE=false` (both set in `docker-compose.yml`).

## Troubleshooting

- **401 from n8n (`invalid_signature`)**: `N8N_WEBHOOK_SECRET` in `n8n/.env` differs from the Convex env var (recreate the container after editing `.env`: `docker compose up -d --force-recreate n8n`), or the body was altered in transit (raw body).
- **401 `stale_timestamp` / 401 from Convex**: clock skew over 300 s between host, container and Convex. Check `date` and `docker compose exec n8n date`.
- **Convex returns 500 `Server misconfigured`**: `N8N_API_SECRET` is not set in Convex.
- **n8n cannot reach Convex (claim fails, 502)**: `host.docker.internal` is provided through `extra_hosts: host-gateway`. Test: `docker compose exec n8n wget -qO- http://host.docker.internal:3211/` (any HTTP response, even 404, means reachable). Convex's site URL must be port 3211.
- **404 from the webhook**: the workflow is not published or n8n was not restarted after publishing. Run `n8n list:workflow`, `n8n publish:workflow --id=...`, then restart.
- **"Credential not found" / email fails**: import `n8n/credentials/mailpit-smtp.json` (the name must be `LendLoop Mailpit SMTP`). A `getaddrinfo ENOTFOUND mailpit` error means the mailpit container is stopped.
- **Events stuck failed in Convex**: Admin > Automation > Replay, or `devSeed:replayFailedEvents` locally. n8n dedupes by event id, so replay never sends a second email once one was sent.
- **Reset everything**: `docker compose down -v` (deletes workflows, credentials, executions).

## Demo data

`pnpm seed:demo` creates a believable neighbourhood (6 neighbours, 15 tools across all categories, 3 Trusted Lenders, 2 upcoming loans, 1 in progress, 1 overdue, 1 pending request); it skips if already present, and attaches one freely licensed photo per tool from `scripts/demo-photos/` (credits in `CREDITS.md`). `pnpm seed:clean` deletes every seeded row (users with clerkId prefix `seed_`, `@example.test` emails, plus dependents). Real users are never touched. Dry run: `CONVEX_AGENT_MODE=anonymous npx convex run devSeed:purgeSeedData '{"dryRun":true}'`.
