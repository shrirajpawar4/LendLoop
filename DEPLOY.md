# Deploying LendLoop (demo, no custom domain)

Target: Vercel (`*.vercel.app`) for Next.js, a Convex Cloud production deployment, the existing Clerk **development** instance, n8n on Railway, Resend with a verified sending subdomain (`LendLoop <noreply@lendloop.shreee.xyz>`; see "Verified sending domain" in [n8n/railway.md](n8n/railway.md)). This guide only describes the steps; nothing here is automated.

Rules that still apply: environment variables hold only keys and secrets; everything else is in `config/app.config.ts`. Never commit secrets. Generate NEW signing secrets for production (do not reuse local ones).

Values you collect along the way (keep them in a password manager, not the repo):

| Value | Where it comes from |
| --- | --- |
| Convex prod URL `https://<name>.convex.cloud` and site URL `https://<name>.convex.site` | Convex dashboard > production deployment > Settings > URL & Deploy Key (step 1) |
| `CONVEX_DEPLOY_KEY` (production) | same page, "Generate Production Deploy Key" |
| `N8N_WEBHOOK_SECRET`, `N8N_API_SECRET`, `N8N_ENCRYPTION_KEY` | you: `openssl rand -hex 32` three times, all different |
| `RESEND_API_KEY` | https://resend.com/api-keys |
| Resend account owner's email | the address you signed up to Resend with (only needed with the `onboarding@resend.dev` test sender) |
| Railway domain `https://<name>.up.railway.app` | Railway > service > Networking (step 2) |
| Clerk keys | Clerk dashboard > API keys (the same dev instance you use locally) |
| Admin email(s) | yours; must be the verified email of your Clerk account |

## 0. Prerequisites

- GitHub repo pushed, accounts for Convex, Railway, Vercel, Resend (you create them).
- `pnpm install` works locally; `pnpm typecheck && pnpm lint && pnpm test && pnpm build` are green.

## 1. Convex production

```bash
npx convex login                       # once, with your Convex account
npx convex deploy                      # creates/pushes the production deployment of this project (prints its URL)
```

Copy the production URL (`.convex.cloud`) and the HTTP actions URL (`.convex.site`) from the dashboard. Then set the production env vars (NEW values, not the local ones):

```bash
npx convex env set --prod ADMIN_EMAILS "you@example.com"
npx convex env set --prod N8N_WEBHOOK_SECRET "<secret 1>"
npx convex env set --prod N8N_API_SECRET "<secret 2>"
```

Crons (`convex/crons.ts`: outbox retry every 5 min and maintenance) run automatically in production. The deployment picks its environment from its built-in `CONVEX_SITE_URL` (`https://...convex.site` means `production`), so delivery uses `environments.production.n8nWebhookUrl`; until you fill that in (step 3) events are marked `failed` with a clear message and can be replayed from Admin > Automation.

Note: Railway's free plan forces Serverless (n8n sleeps when idle). Webhook deliveries rely on the outbox retries during the 2-3 min cold start, and a Convex cron (`wake n8n`, 08:50 UTC) pings n8n's `/healthz` so the 09:00 UTC reminder schedule still fires. Open the n8n URL before a demo to pre-warm it.

## 2. n8n on Railway

Follow [n8n/railway.md](n8n/railway.md): root directory `/n8n`, Dockerfile deploy, volume at `/home/node/.n8n`, generate a domain (target port 5678), set the env table (use the same `N8N_WEBHOOK_SECRET` / `N8N_API_SECRET` as in Convex prod, `CONVEX_SITE_URL=https://<name>.convex.site`, `EMAIL_PROVIDER=resend`, `EMAIL_FROM=LendLoop <noreply@lendloop.shreee.xyz>` (leave `EMAIL_REDIRECT_TO` unset; set it to the Resend owner email only if you use `onboarding@resend.dev`), `WEBHOOK_URL=https://<railway-domain>/`). Create the n8n owner account right away.

Check: `curl -s -o /dev/null -w "%{http_code}\n" -X POST -d '{}' https://<railway-domain>/webhook/lendloop-requests` prints `401`.

## 3. Fill the `TODO(deploy)` values and push

In `config/app.config.ts`, `environments.production`:

| Key | Value |
| --- | --- |
| `convexUrl` | `https://<name>.convex.cloud` |
| `convexSiteUrl` | `https://<name>.convex.site` |
| `n8nWebhookUrl` | `https://<railway-domain>/webhook/lendloop-requests` |
| `n8nBaseUrl` | `https://<railway-domain>` |

The Clerk issuer (`clerk.jwtIssuerDomain`) is shared with local (same dev instance). Then:

```bash
pnpm typecheck && pnpm test
git add config/app.config.ts && git commit -m "Fill production deploy URLs" && git push
npx convex deploy                      # re-push functions so they see the new production n8n URL
```

`convex/auth.config.ts` uses only the (shared) Clerk issuer, so it needs no per-environment value.

## 4. Vercel

1. Import the GitHub repo. Framework preset: Next.js. Install command: `pnpm install`.
2. **Build command**: `npx convex deploy --cmd 'pnpm build'` (deploys Convex functions and sets `NEXT_PUBLIC_CONVEX_URL` for the build; `lib/env.ts` reads it, falling back to the local URL only when unset).
3. Environment variables (Production):
   - `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`
   - `CLERK_SECRET_KEY`
   - `CONVEX_DEPLOY_KEY` (the production deploy key from step 1)
4. Do not set `CONVEX_DEPLOYMENT`, `CONVEX_AGENT_MODE` or `NEXT_PUBLIC_CONVEX_URL` on Vercel. `CONVEX_AGENT_MODE` is only used by the local `pnpm dev:convex` script and is not referenced by `pnpm build`.
5. Deploy and note the `https://<project>.vercel.app` URL.

## 5. Clerk (existing dev instance)

- The JWT template `convex` with claims `aud: "convex"`, `email`, `email_verified`, `name` already exists (same instance as local). Nothing to change.
- Clerk development keys are meant to work on non-localhost preview domains such as `*.vercel.app` (Clerk docs, "Deploying a Clerk app to Vercel"); production keys would need a domain you own, which is why this demo stays on the dev instance. Expect the "Development mode" banner. If sign-in is rejected on the Vercel domain, add the Vercel URL to the instance's allowed origins/domains in the Clerk dashboard (NEEDS MANUAL CHECK on first deploy).
- Sign in once on the deployed site with the admin email so the `admin` role is applied.

## 6. Seed demo data (optional)

The seed helpers stay internal; `convex run --prod` uses your deploy credentials (logged in, or `CONVEX_DEPLOY_KEY` exported in your shell).

```bash
pnpm seed:demo --prod --yes      # prints "Target: PRODUCTION deployment https://..." first; uploads the demo photos too
pnpm seed:clean --prod --yes     # removes it again (never touches real users)
```

Without `--yes` the scripts refuse to write to production. Demo users are fake (`seed_` ids, `@example.test` emails), so with `EMAIL_REDIRECT_TO` set their notification emails land in your inbox only. In production without it, mail to `@example.test` addresses will not be delivered (expect bounces in Resend logs).

## 7. Verify production

1. Open the Vercel URL, sign in with the admin email; Admin menu is visible.
2. Browse tools (seeded ones show photos). Request a tool owned by a seeded lender for dates in the future.
3. Resend dashboard > Logs shows one email; the recipient's inbox has the email (if `EMAIL_REDIRECT_TO` is set, yours has `[demo -> lender@example.test] New borrow request for ...`).
4. Admin > Automation: no failed events; the event shows delivered/notified.
5. n8n UI (Railway domain) > workflow "LendLoop - Overdue reminders" > Execute workflow. If the demo has its overdue loan, one reminder email arrives; running it twice does not send a second one.
6. Optional: `pnpm smoke:n8n` is local-only (it uses the local Convex and Docker stack); there is no prod smoke run on purpose, because it would write test rows into production.

## 8. Troubleshooting

- Events `failed` with "n8n webhook URL is not configured": step 3 not done or not re-deployed.
- n8n returns 401 `invalid_signature`: the `N8N_WEBHOOK_SECRET` in Railway differs from Convex prod.
- Convex returns 401 to n8n: `N8N_API_SECRET` differs, or `CONVEX_SITE_URL` in Railway points to the wrong deployment.
- Resend 403/422 "only send to your own email": you are sending from `onboarding@resend.dev` and `EMAIL_REDIRECT_TO` is unset or not the Resend account owner's address; or switch to the verified-domain `EMAIL_FROM`.
- "No auth provider found matching the given token": see README troubleshooting (JWT template `aud`, issuer).
