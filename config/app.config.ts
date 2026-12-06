/**
 * Committed, typed, non-secret app config. Imported by both Next and Convex.
 * Env vars hold ONLY keys and secrets; everything else lives here.
 * Production values: edit this file (or add a production block later).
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
  convex: {
    url: "http://127.0.0.1:3210",
    siteUrl: "http://127.0.0.1:3211",
  },
  n8n: {
    webhookUrl: "http://localhost:5678/webhook/lendloop-requests",
    baseUrl: "http://localhost:5678",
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
