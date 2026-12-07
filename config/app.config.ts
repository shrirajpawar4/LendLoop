/**
 * Committed, typed, non-secret app config. Imported by both Next and Convex.
 * Env vars hold ONLY keys and secrets; everything else lives here.
 * Environment-specific URLs live in `environments` (local | production). Which one applies is decided at
 * runtime by `selectEnvironment` (config/environment.ts). Production values marked TODO(deploy) must be
 * filled in after the deployments exist (see DEPLOY.md).
 */
export const appConfig = {
  clerk: {
    signInUrl: "/sign-in",
    signUpUrl: "/sign-up",
    // TODO(user): replace with your Clerk instance's Frontend API URL (Clerk dashboard ->
    // API keys / the 'convex' JWT template issuer). Auth will not work until you edit this.
    jwtIssuerDomain: "https://evolved-anchovy-4620.clerk.accounts.dev",
    applicationID: "convex",
  },
  environments: {
    local: {
      convexUrl: "http://127.0.0.1:3210",
      convexSiteUrl: "http://127.0.0.1:3211",
      n8nWebhookUrl: "http://localhost:5678/webhook/lendloop-requests",
      n8nBaseUrl: "http://localhost:5678",
    },
    production: {
      // TODO(deploy): Convex production deployment URL (https://<name>.convex.cloud), from `npx convex deploy`
      // output or the Convex dashboard. `convex deploy` also sets NEXT_PUBLIC_CONVEX_URL at build time.
      convexUrl: "https://TODO-deploy-convex-prod.convex.cloud",
      // TODO(deploy): Convex production HTTP actions URL (https://<name>.convex.site).
      convexSiteUrl: "https://TODO-deploy-convex-prod.convex.site",
      // TODO(deploy): n8n webhook on Railway: https://<railway-domain>/webhook/lendloop-requests
      n8nWebhookUrl: "https://TODO-deploy-n8n.up.railway.app/webhook/lendloop-requests",
      // TODO(deploy): n8n public base URL on Railway: https://<railway-domain>
      n8nBaseUrl: "https://TODO-deploy-n8n.up.railway.app",
    },
  },
  n8n: {
    // Mailpit (local SMTP sink started by docker-compose); used by scripts/smoke-n8n.ts and docs.
    mailpitUrl: "http://localhost:8025",
  },
  webhook: {
    signatureToleranceSeconds: 300,
    outboxMaxAttempts: 5,
    backoffBaseSeconds: 30,
    deliveryTimeoutSeconds: 10,
    claimLeaseSeconds: 600,
  },
  photos: {
    allowedTypes: ["image/jpeg", "image/png", "image/webp"],
    maxBytes: 5 * 1024 * 1024,
  },
  reminders: {
    time: "09:00",
    timezone: "UTC",
  },
} as const;

export type AppConfig = typeof appConfig;
