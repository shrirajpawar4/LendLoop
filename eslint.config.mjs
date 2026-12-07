import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

export default defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    files: ["**/*.{ts,tsx,js,jsx,mjs}"],
    rules: {
      "no-restricted-syntax": [
        "error",
        {
          selector: "MemberExpression[object.name='process'][property.name='env']",
          message:
            "Do not read process.env directly. Use config/app.config.ts, or getSecret() in convex/lib/secrets.ts, convex/lib/runtime.ts or lib/env.ts.",
        },
      ],
    },
  },
  {
    files: ["convex/lib/secrets.ts", "convex/lib/runtime.ts", "lib/env.ts", "**/*.test.ts"],
    rules: { "no-restricted-syntax": "off" },
  },
  globalIgnores([".next/**", "node_modules/**", "convex/_generated/**", "next-env.d.ts"]),
]);
