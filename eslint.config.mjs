import { defineConfig, globalIgnores } from "eslint/config";
import webVitals from "eslint-config-next/core-web-vitals";
import typescript from "eslint-config-next/typescript";
export default defineConfig([
  ...webVitals,
  ...typescript,
  globalIgnores([
    "convex/_generated/**",
    "playwright-report/**",
    "test-results/**",
    "coverage/**",
  ]),
]);
