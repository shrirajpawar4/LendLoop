/**
 * Committed, typed, non-secret app config. Imported by both Next and Convex.
 * Env vars hold ONLY keys and secrets; everything else lives here.
 * Environment-specific URLs live in `environments` (local | production). Which one applies is decided at
 * runtime by `selectEnvironment` (config/environment.ts). Production values are the deployed Convex and
 * Railway n8n URLs (see DEPLOY.md).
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
      convexUrl: "https://sensible-firefly-604.convex.cloud",
      convexSiteUrl: "https://sensible-firefly-604.convex.site",
      n8nWebhookUrl: "https://lendloop-production-06622b5e.up.railway.app/webhook/lendloop-requests",
      n8nBaseUrl: "https://lendloop-production-06622b5e.up.railway.app",
    },
  },
  n8n: {
    // Mailpit (local SMTP sink started by docker-compose); used by scripts/smoke-n8n.ts and docs.
    mailpitUrl: "http://localhost:8025",
  },
  // Railway free plan forces Serverless: n8n sleeps when idle, so its own scheduleTrigger never fires.
  // A Convex cron GETs `<n8nBaseUrl>/healthz` shortly before the 09:00 UTC reminder run to wake it.
  n8nWake: {
    enabled: true,
    hourUtc: 8,
    minuteUtc: 50,
    timeoutSeconds: 20,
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
