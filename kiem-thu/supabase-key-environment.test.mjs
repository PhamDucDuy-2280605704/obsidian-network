import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";

const root = process.cwd();
const read = (relativePath) => readFileSync(path.join(root, relativePath), "utf8");

test("Supabase config accepts HTTP only for loopback IPv4/IPv6/localhost", () => {
  const env = read("src/lib/supabase/env.ts");
  const local = read("src/lib/supabase/local.ts");

  assert.match(env, /const ipv4Loopback = \["127", "0", "0", "1"\]\.join\("\."\)/);
  assert.match(env, /const isLoopback = \["localhost", "::1", "\[::1\]", ipv4Loopback\]\.includes\(hostname\)/);
  assert.match(env, /const isLocalHttp = parsed\.protocol === "http:" && isLoopback/);
  assert.match(env, /parsed\.protocol !== "https:" && !isLocalHttp/);
  assert.match(env, /parsed\.pathname !== "\/"/);

  assert.match(local, /const ipv4Loopback = \["127", "0", "0", "1"\]\.join\("\."\)/);
  assert.match(local, /return \["localhost", "::1", "\[::1\]", ipv4Loopback\]\.includes\(hostname\)/);
});

test("server privileged client prefers modern sb_secret key and retains a legacy fallback", () => {
  const service = read("src/lib/supabase/service.ts");

  assert.match(service, /import ["']server-only["']/);
  assert.match(service, /process\.env\.SUPABASE_SECRET_KEY\?\.trim\(\)/);
  assert.match(service, /process\.env\.SUPABASE_SERVICE_ROLE_KEY\?\.trim\(\)/);
  assert.match(service, /serviceKey\.startsWith\(["']sb_secret_["']\)/);
  assert.match(service, /isLegacyServiceRoleJwt\(serviceKey\)/);
  assert.match(service, /payload\.role === "service_role"/);
  assert.match(service, /payload\.exp > Math\.floor\(Date\.now\(\) \/ 1000\)/);
  assert.doesNotMatch(service, /NEXT_PUBLIC_SUPABASE_SECRET_KEY/);
});

test("environment example documents only the modern secret key as preferred", () => {
  const envExample = read(".env.example");
  const deployment = read("docs/DEPLOYMENT.md");

  assert.match(envExample, /^SUPABASE_SECRET_KEY=sb_secret_REPLACE_WITH_HOSTED_SECRET_KEY$/m);
  assert.match(envExample, /SUPABASE_SERVICE_ROLE_KEY=.*legacy/i);
  assert.match(deployment, /SUPABASE_SECRET_KEY/);
  assert.match(deployment, /SUPABASE_SERVICE_ROLE_KEY.*tương thích ngược/);

  const notice = read("src/components/auth/supabase-setup-notice.tsx");
  const smoke = read("scripts/smoke-check.mjs");
  assert.match(notice, /Chưa cấu hình Supabase\./);
  assert.match(notice, /Supabase Hosted hoặc Supabase Local/);
  assert.match(smoke, /Chưa cấu hình Supabase\./);

  const hostedLauncher = read("scripts/START-HOSTED-LOCAL.ps1");
  assert.match(hostedLauncher, /https:\/\/bgmyndhwlkglqrvfunsx\.supabase\.co/);
  assert.match(hostedLauncher, /process\.env|\$env:NEXT_PUBLIC_SUPABASE_URL/);
  assert.match(hostedLauncher, /\$env:SUPABASE_SECRET_KEY = \$secretKey/);
  assert.match(hostedLauncher, /Remove-Item Env:\\SUPABASE_SERVICE_ROLE_KEY/);
  assert.doesNotMatch(hostedLauncher, /Write-Host[^\\r\\n]*secretKey|Write-Output[^\\r\\n]*secretKey/i);
  assert.match(hostedLauncher, /OBSIDIAN_PG_TEST_LOCAL = '0'/);
});
