import { defineConfig, globalIgnores } from "eslint/config";
import webVitals from "eslint-config-next/core-web-vitals";
import typescript from "eslint-config-next/typescript";
export default defineConfig([
  ...webVitals,
  ...typescript,
  globalIgnores([
    ".local/**",
    "out/**",
    "demo/assets/gsap.min.js",
    "demo/.hyperframes/**",
    "convex/_generated/**",
    "playwright-report/**",
    "test-results/**",
    "coverage/**",
  ]),
]);
