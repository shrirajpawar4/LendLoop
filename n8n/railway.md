# Deploying n8n on Railway

The image in `n8n/Dockerfile` is `n8nio/n8n:3.4.4` plus the three workflows and the SMTP credential. On every start `docker-entrypoint-lendloop.sh` imports the credential, imports the workflows (`--separate`, matched by their fixed ids, so it is idempotent), publishes the three workflow ids (`lendloopErrorHdl`, `lendloopRequests`, `lendloopOverdue1`) and then starts n8n. On a brand-new volume the first credential import fails with "No active encryption key found" (n8n only registers its key once the server has started), so the script boots n8n briefly, stops it and retries. Any import or publish failure aborts the start, so the deployment fails visibly instead of serving without workflows. The workflows are the source of truth in git: edits made in the n8n editor are overwritten on the next restart.

## Service setup (Railway dashboard)

Verified against the Railway docs (docs.railway.com: Dockerfiles, Volumes, Domains, Monorepo guides).

1. New project, **Deploy from GitHub repo**, pick this repo.
2. Service **Settings**: set **Root Directory** to `/n8n` (Railway then only pulls that folder, and finds `n8n/Dockerfile` because it looks for a file named `Dockerfile` at the root of the source directory).
3. **Volume**: add a volume to the service, mount path `/home/node/.n8n` (workflow DB, credentials, encryption key state). One volume per service; the image must not declare `VOLUME` (it does not). A redeploy has brief downtime because two deployments cannot mount the same volume.
4. **Variables**: add everything in the table below.
5. **Networking > Public Networking > Generate Domain**. Railway detects the listening port; if it asks, choose target port `5678`. Copy the domain (`https://<name>.up.railway.app`); it goes into `WEBHOOK_URL`, `N8N_HOST` and `config/app.config.ts` (DEPLOY.md).
6. Deploy. In the deploy logs you should see `[lendloop] publishing workflow ...` three times and `Editor is now accessible`.
7. **Immediately** open `https://<railway-domain>` and create the owner account. Until then anyone who finds the URL can claim the instance and read `$env` through a Code node.

## Environment variables

| Variable | Value | Secret? |
| --- | --- | --- |
| `N8N_ENCRYPTION_KEY` | `openssl rand -hex 32`. Never change it after the first start | **secret** |
| `N8N_WEBHOOK_SECRET` | same value as Convex prod `N8N_WEBHOOK_SECRET` (Convex -> n8n signing) | **secret** |
| `N8N_API_SECRET` | same value as Convex prod `N8N_API_SECRET` (n8n -> Convex signing, different from the one above) | **secret** |
| `RESEND_API_KEY` | from https://resend.com/api-keys | **secret** |
| `EMAIL_PROVIDER` | `resend` | no |
| `EMAIL_FROM` | `LendLoop <noreply@lendloop.shreee.xyz>` (address on the Resend-verified subdomain; `onboarding@resend.dev` only for the demo test sender) | no |
| `EMAIL_REDIRECT_TO` | unset in production; set only when using `onboarding@resend.dev` (then the Resend account owner's inbox) | no |
| `RESEND_API_BASE` | `https://api.resend.com` | no |
| `CONVEX_SITE_URL` | Convex production HTTP actions URL, `https://<name>.convex.site` | no |
| `NODE_FUNCTION_ALLOW_BUILTIN` | `crypto` | no |
| `N8N_BLOCK_ENV_ACCESS_IN_NODE` | `false` | no |
| `GENERIC_TIMEZONE` | `UTC` | no |
| `TZ` | `UTC` | no |
| `N8N_HOST` | `<name>.up.railway.app` (no scheme) | no |
| `N8N_PROTOCOL` | `https` | no |
| `WEBHOOK_URL` | `https://<name>.up.railway.app/` (trailing slash) | no |
| `N8N_PORT` | `5678` | no |
| `PORT` | `5678` (Railway injects `PORT`; pinning it to the same value keeps n8n and the domain target port aligned) | no |
| `N8N_DIAGNOSTICS_ENABLED` | `false` | no |
| `N8N_VERSION_NOTIFICATIONS_ENABLED` | `false` | no |
| `N8N_PERSONALIZATION_ENABLED` | `false` | no |
| `RAILWAY_RUN_UID` | `0`, **required**. The image runs as the non-root user `node`, but Railway volumes are root-owned, so without it n8n fails with EACCES on `/home/node/.n8n/config`. `N8N_USER_FOLDER=/home/node` is already set in the image so root still uses the mounted path | no |

The memory settings (`NODE_OPTIONS`, `N8N_RUNNERS_MAX_OLD_SPACE_SIZE`, `NODES_INCLUDE`, `N8N_DISABLED_MODULES`, `N8N_COMMUNITY_PACKAGES_ENABLED`) are baked into the image (`n8n/Dockerfile`); do not set them in Railway.

`EMAIL_REDIRECT_TO`: while set, every email (both workflows, both providers) goes to that address, with subject `[demo -> original@recipient] ...` and a first line in the body naming the original recipient. Leave it empty or unset to send to the real recipients (needs a Resend-verified domain in `EMAIL_FROM`; production runs this way).

### Verified sending domain

1. In Resend > Domains, add the subdomain (e.g. `lendloop.shreee.xyz`).
2. Add the DNS records Resend shows (DKIM TXT `resend._domainkey.lendloop`; SPF TXT and MX on `send.lendloop`). On Cloudflare set them to **DNS only** (not proxied). Scoped to the subdomain, so the root domain's mail is untouched.
3. Click Verify in Resend, then set `EMAIL_FROM` to an address on it and unset `EMAIL_REDIRECT_TO`.

## Memory on the free plan

The free plan gives about 512 MB for the whole container, and stock n8n 3.4.4 OOMs there. The image therefore sets `NODE_OPTIONS=--max-old-space-size=300 --max-semi-space-size=4` (240 runs out of JS heap, 340 gets the container OOM-killed), `N8N_RUNNERS_MAX_OLD_SPACE_SIZE=64`, `N8N_COMMUNITY_PACKAGES_ENABLED=false`, `N8N_DISABLED_MODULES` (unused modules off) and `NODES_INCLUDE` (only the node types our workflows use). Tested with `docker run --memory=512m`: peak 487 MiB, webhook returns 401.

**Adding a new node type to a workflow requires adding it to `NODES_INCLUDE` in `n8n/Dockerfile`**, otherwise n8n will not load it. `n8n/dockerfile.test.ts` fails CI if the list and `n8n/workflows/*.json` differ.

## Verify

- `https://<railway-domain>/healthz` returns `{"status":"ok"}`.
- `curl -s -o /dev/null -w "%{http_code}" -X POST -d '{}' https://<railway-domain>/webhook/lendloop-requests` returns `401` (webhook registered, unsigned request rejected). `404` means the workflow is not published; check the deploy logs.
- Editor > Workflows: three workflows, all published.

## Notes

- Secrets are set only in the Railway Variables tab. The workflow JSON and the image contain none. Do not paste them into the repo.
- The SMTP credential (`LendLoop Mailpit SMTP`) is imported but unused in `resend` mode.
- Railway free/trial volumes are small (0.5 GB) and one volume per service; plenty for this workload.

- Railway free plan forces Serverless: the container sleeps after ~10 min without outbound traffic, and an inbound request wakes it (cold start ~2-3 min). Webhook deliveries survive this via the outbox retries (30 s backoff base, 5 attempts). The n8n daily schedule cannot fire while asleep, so a Convex cron (`wake n8n`, 08:50 UTC, `appConfig.n8nWake`) GETs `/healthz` before the 09:00 UTC reminder run. Optionally open the n8n URL a few minutes before a demo to pre-warm it.
