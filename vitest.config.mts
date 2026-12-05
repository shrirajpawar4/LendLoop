import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "node",
    include: ["**/*.test.ts"],
    exclude: ["node_modules/**", ".next/**"],
    // convex/ function tests opt in to the edge runtime via `// @vitest-environment edge-runtime`
    server: { deps: { inline: ["convex-test"] } },
  },
});
