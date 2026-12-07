// @vitest-environment edge-runtime
import { convexTest } from "convex-test";
import { afterEach, describe, expect, it, vi } from "vitest";
import { internal } from "./_generated/api";
import schema from "./schema";
import { appConfig } from "../config/app.config";
import { n8nWakeUrl } from "./maintenance";

const modules = import.meta.glob(["./**/*.ts", "./**/*.js", "!./**/*.test.ts", "!./**/*.d.ts"]);

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("wakeN8n", () => {
  it("GETs the production healthz URL on a cloud deployment", async () => {
    vi.stubEnv("CONVEX_SITE_URL", "https://happy-animal-123.convex.site");
    const fetchMock = vi.fn(async () => new Response("{}", { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    vi.spyOn(console, "log").mockImplementation(() => {});
    await convexTest(schema, modules).action(internal.maintenance.wakeN8n, {});
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe(`${appConfig.environments.production.n8nBaseUrl}/healthz`);
    expect(init.method).toBe("GET");
  });

  it("does nothing in the local environment", async () => {
    vi.stubEnv("CONVEX_SITE_URL", appConfig.environments.local.convexSiteUrl);
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    vi.spyOn(console, "log").mockImplementation(() => {});
    await convexTest(schema, modules).action(internal.maintenance.wakeN8n, {});
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("does not throw when fetch rejects", async () => {
    vi.stubEnv("CONVEX_SITE_URL", "https://happy-animal-123.convex.site");
    vi.stubGlobal("fetch", vi.fn(async () => { throw new Error("aborted"); }));
    vi.spyOn(console, "log").mockImplementation(() => {});
    await expect(convexTest(schema, modules).action(internal.maintenance.wakeN8n, {})).resolves.toBeNull();
  });
});

describe("n8nWakeUrl", () => {
  it("is null for local, disabled, or placeholder base URLs", () => {
    expect(n8nWakeUrl("local")).toBeNull();
    expect(n8nWakeUrl("production", false)).toBeNull();
    const prod = appConfig.environments.production as { n8nBaseUrl: string };
    const original = prod.n8nBaseUrl;
    prod.n8nBaseUrl = "https://TODO-deploy.example";
    try {
      expect(n8nWakeUrl("production")).toBeNull();
    } finally {
      prod.n8nBaseUrl = original;
    }
  });
});
