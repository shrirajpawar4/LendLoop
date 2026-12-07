import { describe, expect, it } from "vitest";
import { appConfig } from "./app.config";
import { environmentConfig, isPlaceholder, selectEnvironment } from "./environment";

describe("selectEnvironment", () => {
  it("is local for loopback Convex site URLs", () => {
    expect(selectEnvironment("http://127.0.0.1:3211")).toBe("local");
    expect(selectEnvironment("http://localhost:3211")).toBe("local");
    expect(selectEnvironment("  HTTP://LOCALHOST:3211 ")).toBe("local");
  });
  it("is production for cloud URLs", () => {
    expect(selectEnvironment("https://happy-animal-123.convex.site")).toBe("production");
  });
  it("is production when unset or empty (never fall back to localhost in the cloud)", () => {
    expect(selectEnvironment(undefined)).toBe("production");
    expect(selectEnvironment("")).toBe("production");
  });
  it("does not treat lookalike hosts as local", () => {
    expect(selectEnvironment("https://127.0.0.1.evil.example")).toBe("production");
    expect(selectEnvironment("http://localhost.evil.example")).toBe("production");
    expect(selectEnvironment("not a url")).toBe("production");
  });
});

describe("environment config", () => {
  it("local values match the dev stack", () => {
    const l = environmentConfig("local");
    expect(l.convexSiteUrl).toBe("http://127.0.0.1:3211");
    expect(l.n8nWebhookUrl).toBe("http://localhost:5678/webhook/lendloop-requests");
    expect(isPlaceholder(l.n8nWebhookUrl)).toBe(false);
  });
  it("production webhook path matches local, and placeholders are detected until filled", () => {
    const p = appConfig.environments.production;
    expect(new URL(p.n8nWebhookUrl).pathname).toBe(new URL(appConfig.environments.local.n8nWebhookUrl).pathname);
    expect(p.n8nWebhookUrl.startsWith("https://")).toBe(true);
    expect(isPlaceholder("https://TODO-deploy-n8n.up.railway.app")).toBe(true);
    expect(isPlaceholder("https://lendloop-n8n.up.railway.app")).toBe(false);
  });
});
