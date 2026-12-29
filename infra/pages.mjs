import { cpSync, mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { execFileSync } from "node:child_process";
const basePath = process.env.PAGES_PATH ?? "/LendLoop";
if (!/^\/[A-Za-z0-9_-]+$/.test(basePath))
  throw Error("Expected a repository path");
mkdirSync(".local", { recursive: true });
const dir = mkdtempSync(".local/static-");
for (const file of [
  "components",
  "public",
  "package.json",
  "tsconfig.json",
  "app",
]) {
  cpSync(file, dir + "/" + file, {
    recursive: true,
    filter: (src) =>
      !["app/live.tsx", "app/providers.tsx", "app/tools"].includes(src),
  });
}
writeFileSync(
  dir + "/app/providers.tsx",
  'export {default,useSession} from "./Sandbox"\n',
);
mkdirSync(dir + "/app/tool");
writeFileSync(
  dir + "/app/tool/page.tsx",
  `"use client";
import {Suspense} from 'react'
import {useSearchParams} from 'next/navigation'
import {ToolDetail} from '@/components/ToolDetail'
function Selected(){const id=useSearchParams().get('id')??'';return <ToolDetail key={id} id={id}/>}
export default function Page(){return <Suspense fallback={<p>Loading tool…</p>}><Selected/></Suspense>}`,
);
writeFileSync(
  dir + "/next.config.mjs",
  "export default " +
    JSON.stringify({
      output: "export",
      basePath,
      trailingSlash: true,
      images: { unoptimized: true },
      experimental: { useTypeScriptCli: false },
    }),
);
execFileSync(resolve("node_modules/.bin/next"), ["build", "--webpack"], {
  cwd: dir,
  stdio: "inherit",
  env: {
    PATH: process.env.PATH,
    HOME: process.env.HOME,
    NEXT_TELEMETRY_DISABLED: "1",
    NEXT_PUBLIC_BASE_PATH: basePath,
    NEXT_PUBLIC_PAGES: "true",
  },
});
cpSync(dir + "/out", "out" + basePath, { recursive: true });
writeFileSync("out" + basePath + "/.nojekyll", "");
