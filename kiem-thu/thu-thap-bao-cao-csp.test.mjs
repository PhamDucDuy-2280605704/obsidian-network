import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";
import {
  MAX_CSP_REPORT_BYTES,
  createCspReportLogGate,
  isSupportedCspReportContentType,
  normalizeCspReportPayload,
  resolveCspReportingEndpoint,
} from "../src/lib/security/csp-report.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (relativePath) => readFile(path.join(root, relativePath), "utf8");

const baseReport = {
  document: "https://obsidian-network-two.vercel.app/overview",
  blocked: "https://cdn.example.test/app.js",
  source: null,
  violatedDirective: "script-src-elem",
  effectiveDirective: "script-src-elem",
  disposition: "report",
  statusCode: 200,
  lineNumber: 12,
  columnNumber: 3,
};

test("legacy CSP report is normalized and drops query, fragment and opaque path tokens", () => {
  const reports = normalizeCspReportPayload({
    "csp-report": {
      "document-uri": "https://app.example.test/workspace/123e4567-e89b-12d3-a456-426614174000?token=secret#fragment",
      "source-file": "https://app.example.test/assets/safe%0Aforged-log-line.js",
      "blocked-uri": "https://cdn.example.test/assets/opaque_token_12345678901234567890123456789012.js?secret=1",
      "violated-directive": "script-src-elem",
      "effective-directive": "script-src-elem",
      disposition: "report",
      "status-code": 200,
      "line-number": 9,
      "column-number": 4,
      sample: "password=must-not-be-logged",
      referrer: "https://private.example.test/?token=must-not-be-logged",
    },
  });

  assert.equal(reports.length, 1);
  assert.equal(reports[0].document, "https://app.example.test/workspace/[redacted]");
  assert.equal(reports[0].blocked, "https://cdn.example.test/assets/[redacted].js");
  assert.equal(reports[0].source, "https://app.example.test/assets/safe forged-log-line.js");
  assert.equal(reports[0].lineNumber, 9);
  assert.equal(JSON.stringify(reports).includes("must-not-be-logged"), false);
  assert.equal(JSON.stringify(reports).includes("token=secret"), false);
  assert.equal(JSON.stringify(reports).includes("\\n"), false);
});


test("Reporting API endpoint is absolute HTTPS and only enabled for Vercel Production", () => {
  const ipv4Loopback = "https://" + ["127", "0", "0", "1"].join(".");
  assert.equal(
    resolveCspReportingEndpoint({
      vercelEnv: "production",
      vercelProjectProductionUrl: "obsidian-network-two.vercel.app",
      workspaceAppUrl: "https://fallback.example.test",
    }),
    "https://obsidian-network-two.vercel.app/api/security/csp-report",
  );
  assert.equal(
    resolveCspReportingEndpoint({ vercelEnv: "production", workspaceAppUrl: "https://obsidian-network-two.vercel.app" }),
    "https://obsidian-network-two.vercel.app/api/security/csp-report",
  );
  assert.equal(
    resolveCspReportingEndpoint({ vercelEnv: "preview", vercelProjectProductionUrl: "obsidian-network-two.vercel.app" }),
    null,
  );
  assert.equal(
    resolveCspReportingEndpoint({ vercelEnv: "production", workspaceAppUrl: "http://localhost:3000" }),
    null,
  );
  assert.equal(
    resolveCspReportingEndpoint({ vercelEnv: "production", workspaceAppUrl: "https://example.test/path" }),
    null,
  );
  assert.equal(
    resolveCspReportingEndpoint({ vercelEnv: "production", workspaceAppUrl: ipv4Loopback }),
    null,
  );
  assert.equal(
    resolveCspReportingEndpoint({ vercelEnv: "production", workspaceAppUrl: "https://localhost" }),
    null,
  );
  assert.equal(
    resolveCspReportingEndpoint({ vercelEnv: "production", workspaceAppUrl: "https://example.com/?" }),
    null,
  );
});

test("Reporting API payload accepts only csp-violation entries and ignores samples", () => {
  const reports = normalizeCspReportPayload([
    { type: "csp-violation", body: {
      documentURL: "https://app.example.test/login?code=secret",
      blockedURL: "inline",
      violatedDirective: "script-src-elem",
      effectiveDirective: "script-src-elem",
      disposition: "report",
      statusCode: 200,
      sample: "secret inline script",
    } },
    { type: "deprecation", body: { id: "not-a-csp-report" } },
  ]);
  assert.equal(reports.length, 1);
  assert.equal(reports[0].document, "https://app.example.test/login");
  assert.equal(reports[0].blocked, "inline");
  assert.equal(reports[0].violatedDirective, "script-src-elem");
  assert.equal("sample" in reports[0], false);
});

test("malformed, unrelated and empty reports produce no telemetry records", () => {
  assert.deepEqual(normalizeCspReportPayload(null), []);
  assert.deepEqual(normalizeCspReportPayload("not-json"), []);
  assert.deepEqual(normalizeCspReportPayload([{ type: "deprecation", body: {} }]), []);
  assert.deepEqual(normalizeCspReportPayload({}), []);
});

test("report content types are limited to browser CSP and Reporting API media types", () => {
  assert.equal(isSupportedCspReportContentType("application/csp-report"), true);
  assert.equal(isSupportedCspReportContentType("application/reports+json; charset=utf-8"), true);
  assert.equal(isSupportedCspReportContentType("application/json"), true);
  assert.equal(isSupportedCspReportContentType("text/plain"), false);
  assert.equal(isSupportedCspReportContentType("application/x-www-form-urlencoded"), false);
  assert.equal(isSupportedCspReportContentType(null), false);
  assert.equal(MAX_CSP_REPORT_BYTES, 16 * 1024);
});

test("per-process log gate deduplicates reports and enforces a small rolling log budget", () => {
  const gate = createCspReportLogGate({ dedupeWindowMs: 300_000, logWindowMs: 60_000, maxLogsPerWindow: 2 });
  assert.equal(gate(baseReport, 10_000), true);
  assert.equal(gate(baseReport, 11_000), false);
  const second = { ...baseReport, violatedDirective: "img-src" };
  const third = { ...baseReport, violatedDirective: "style-src" };
  assert.equal(gate(second, 12_000), true);
  assert.equal(gate(third, 13_000), false);
  assert.equal(gate(baseReport, 400_000), true);
});

test("dedupe cache remains bounded when unique reports are received", () => {
  const gate = createCspReportLogGate({ dedupeWindowMs: 300_000, logWindowMs: 1, maxLogsPerWindow: 100, maxDedupeEntries: 3 });
  for (let index = 0; index < 8; index += 1) {
    const report = { ...baseReport, violatedDirective: `directive-${index}` };
    assert.equal(gate(report, index * 2), true);
  }
});

test("route streams and bounds the request body, rejects bad input and returns no-store responses", async () => {
  const route = await read("src/app/api/security/csp-report/route.ts");
  assert.match(route, /request\.body\?\.getReader\(\)/);
  assert.match(route, /totalBytes > MAX_CSP_REPORT_BYTES/);
  assert.match(route, /return emptyResponse\(415\)/);
  assert.match(route, /return emptyResponse\(413\)/);
  assert.match(route, /return emptyResponse\(400\)/);
  assert.match(route, /return emptyResponse\(204\)/);
  assert.match(route, /"Cache-Control": "no-store, max-age=0"/);
  assert.match(route, /"X-Content-Type-Options": "nosniff"/);
  assert.match(route, /normalizeCspReportPayload\(payload\)/);
  assert.match(route, /console\.warn\("\[security:csp-report\]", report\)/);
  assert.doesNotMatch(route, /createSupabase|service_role|\.from\(|\.rpc\(|request\.json\(\)/);
});

test("CSP report Route Handler uses the default Node.js runtime with Cache Components", async () => {
  const route = await read("src/app/api/security/csp-report/route.ts");
  const config = await read("next.config.ts");
  assert.match(config, /cacheComponents:\s*true/);
  assert.doesNotMatch(route, /^\s*export\s+const\s+runtime\s*=/m);
});

test("proxy bypasses session refresh only for the public CSP report endpoint", async () => {
  const proxy = await read("src/proxy.ts");
  assert.match(proxy, /pathname === "\/api\/security\/csp-report"\) return NextResponse\.next\(\{ request \}\)/);
});

test("CSP remains report-only and advertises both modern and legacy report destinations", async () => {
  const config = await read("next.config.ts");
  assert.match(config, /cspReportingEndpoint \? \["report-to csp"\] : \[\]/);
  assert.match(config, /"report-uri \/api\/security\/csp-report"/);
  assert.match(config, /import \{ resolveCspReportingEndpoint \} from "\.\/src\/lib\/security\/csp-report\.mjs"/);
  assert.match(config, /vercelEnv: process\.env\.VERCEL_ENV/);
  assert.match(config, /vercelProjectProductionUrl: process\.env\.VERCEL_PROJECT_PRODUCTION_URL/);
  assert.match(config, /workspaceAppUrl: process\.env\.WORKSPACE_APP_URL/);
  assert.match(config, /value: `csp="\$\{cspReportingEndpoint\}"`/);
  assert.doesNotMatch(config, /value: 'csp="\/api\/security\/csp-report"'/);
  assert.match(config, /key: "Content-Security-Policy-Report-Only"/);
  assert.doesNotMatch(config, /key: "Content-Security-Policy"\s*,/);
});

test("central test aggregator registers the collector suite once and derives its count dynamically", async () => {
  const aggregator = await read("kiem-thu/chay-toan-bo.test.mjs");
  assert.equal((aggregator.match(/import "\.\/thu-thap-bao-cao-csp\.test\.mjs";/g) ?? []).length, 1);
  assert.equal((aggregator.match(/"thu-thap-bao-cao-csp\.test\.mjs"/g) ?? []).length, 1);
  assert.match(aggregator, /assert\.equal\(importedSuiteFiles\.length, actualSuiteFiles\.length\)/);
});
