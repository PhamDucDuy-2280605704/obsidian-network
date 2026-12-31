import { readdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

async function walk(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const fullPath = path.join(directory, entry.name);
    if (entry.isDirectory()) files.push(...await walk(fullPath));
    else if (/\.(?:ts|tsx|js|jsx|mjs|cjs)$/.test(entry.name)) files.push(fullPath);
  }
  return files.sort();
}

function findMatching(source, openIndex, openChar, closeChar) {
  let depth = 0;
  let state = "code";
  for (let i = openIndex; i < source.length; i += 1) {
    const char = source[i];
    const next = source[i + 1];
    if (state === "line-comment") {
      if (char === "\n") state = "code";
      continue;
    }
    if (state === "block-comment") {
      if (char === "*" && next === "/") { state = "code"; i += 1; }
      continue;
    }
    if (state === "single" || state === "double" || state === "template") {
      const end = state === "single" ? "'" : state === "double" ? '"' : "`";
      if (char === "\\") { i += 1; continue; }
      if (char === end) state = "code";
      continue;
    }
    if (char === "/" && next === "/") { state = "line-comment"; i += 1; continue; }
    if (char === "/" && next === "*") { state = "block-comment"; i += 1; continue; }
    if (char === "'") { state = "single"; continue; }
    if (char === '"') { state = "double"; continue; }
    if (char === "`") { state = "template"; continue; }
    if (char === openChar) depth += 1;
    else if (char === closeChar) {
      depth -= 1;
      if (depth === 0) return i;
    }
  }
  return -1;
}

export function extractFunctionBodies(source, pattern = /export\s+async\s+function\s+([A-Za-z0-9_]+)\s*\(/g) {
  const functions = [];
  for (const match of source.matchAll(pattern)) {
    const parenOpen = source.indexOf("(", match.index + match[0].length - 1);
    const parenClose = findMatching(source, parenOpen, "(", ")");
    if (parenClose < 0) continue;
    const bodyOpen = source.indexOf("{", parenClose + 1);
    if (bodyOpen < 0) continue;
    const bodyClose = findMatching(source, bodyOpen, "{", "}");
    if (bodyClose < 0) continue;
    functions.push({ name: match[1], body: source.slice(bodyOpen + 1, bodyClose), start: match.index });
  }
  return functions;
}

export function classifyServerAction(filePath, name, body) {
  const normalizedPath = filePath.replaceAll("\\", "/");
  if (normalizedPath.endsWith("/confirm-deletion/page.tsx") &&
      /hashToken\(/.test(body) && /auth\.admin\.deleteUser\(/.test(body)) {
    const legacySingleUseClaim = /\.is\("confirmed_at",\s*null\)/.test(body) &&
      /\.gt\("expires_at"/.test(body);
    const atomicDatabaseClaim = /rpc\(["']claim_account_deletion_request["']/.test(body) &&
      /p_token_hash:\s*hashToken\(token\)/.test(body);
    if (legacySingleUseClaim || atomicDatabaseClaim) return "one-time-token";
  }
  if (normalizedPath.includes("/admin/")) {
    if (/requireAdmin(?:Service)?\s*\(/.test(body)) return "admin-guarded";
    if (/auth\.getUser\(/.test(body) && /current_user_is_platform_admin/.test(body) &&
        /expected_admin_id/.test(body)) return "manual-admin-guard";
    return "review";
  }
  if (/requireCurrentUser\s*\(|requireUser\s*\(|requireWorkspaceWriter\s*\(|requireWorkspaceOwner\s*\(/.test(body)) return "user-guarded";
  return "review";
}

export function classifyRouteHandler(filePath, body, source = "") {
  const normalizedPath = filePath.replaceAll("\\", "/");
  if (/\/api\/security\/csp-report\/route\.ts$/.test(normalizedPath)
      && /readBoundedBody\s*\(\s*request\s*\)/.test(body)
      && /MAX_CSP_REPORT_BYTES/.test(body)
      && /normalizeCspReportPayload\s*\(/.test(body)
      && !/createSupabase|service_role|\.from\(|\.rpc\(/.test(body)
      && (!source || (/request\.body\?\.getReader\(\)/.test(source) && !/createSupabase|service_role|\.from\(|\.rpc\(/.test(source)))) return "public-csp-report";
  if (/\/api\/admin\/auth\/me\/route\.ts$/.test(normalizedPath) && /requireAdmin\s*\(/.test(body)) return "admin-session";
  if (/\/api\/auth\/me\/route\.ts$/.test(normalizedPath) && /requireUser\s*\(/.test(body)) return "user-session";
  if (/\/api\/(?:admin\/)?auth\/login\/route\.ts$/.test(normalizedPath) &&
      /signInWithPassword\s*\(/.test(body) && /current_user_is_platform_admin/.test(body)) return "credential-and-portal-check";
  if (/\/api\/(?:admin\/)?auth\/logout\/route\.ts$/.test(normalizedPath) &&
      /signOut\s*\(/.test(body) && /scope:\s*["']local["']/.test(body)) return "portal-local-logout";
  if (/\/auth\/callback\/route\.ts$/.test(normalizedPath) && /exchangeCodeForSession\s*\(/.test(body)) return "auth-code-callback";
  if (/\/auth\/confirm\/route\.ts$/.test(normalizedPath) && /(?:verifyOtp|exchangeCodeForSession)\s*\(/.test(body)) return "auth-confirmation";
  return "review";
}

function markdownTable(headers, rows) {
  const line = (values) => `| ${values.map((value) => String(value).replaceAll("|", "\\|").replaceAll("\n", " ")).join(" | ")} |`;
  return [line(headers), line(headers.map(() => "---")), ...rows.map(line)].join("\n");
}

export async function buildSecurityEntrypointReport(projectRoot = ROOT) {
  const appRoot = path.join(projectRoot, "src", "app");
  const allFiles = await walk(appRoot);
  const actionRows = [];
  const routeRows = [];
  for (const absolutePath of allFiles) {
    const source = await readFile(absolutePath, "utf8");
    const relative = path.relative(projectRoot, absolutePath).replaceAll("\\", "/");
    const moduleDirective = /^\s*["']use server["']\s*;/m.test(source.slice(0, 500));
    if (moduleDirective) {
      for (const item of extractFunctionBodies(source)) {
        actionRows.push({ file: relative, name: item.name, classification: classifyServerAction(relative, item.name, item.body) });
      }
    }
    if (relative.endsWith("/confirm-deletion/page.tsx")) {
      const inlinePattern = /async\s+function\s+(confirmAction)\s*\(/g;
      for (const item of extractFunctionBodies(source, inlinePattern)) {
        if (/^[\s]*["']use server["']\s*;/.test(item.body)) {
          actionRows.push({ file: relative, name: item.name, classification: classifyServerAction(relative, item.name, item.body) });
        }
      }
    }
    if (relative.endsWith("/route.ts")) {
      const methods = extractFunctionBodies(source, /export\s+async\s+function\s+(GET|POST|PUT|PATCH|DELETE|OPTIONS|HEAD)\s*\(/g);
      for (const item of methods) {
        routeRows.push({ file: relative, method: item.name, classification: classifyRouteHandler(relative, item.body, source), noStore: /no-store/i.test(source) });
      }
    }
  }

  const actionReview = actionRows.filter((row) => row.classification === "review");
  const routeReview = routeRows.filter((row) => row.classification === "review");
  const summary = {
    serverActions: actionRows.length,
    userGuardedActions: actionRows.filter((row) => row.classification === "user-guarded").length,
    adminGuardedActions: actionRows.filter((row) => row.classification === "admin-guarded" || row.classification === "manual-admin-guard").length,
    oneTimeTokenActions: actionRows.filter((row) => row.classification === "one-time-token").length,
    routeHandlers: routeRows.length,
    routeHandlersWithNoStore: routeRows.filter((row) => row.noStore).length,
    reviewNeeded: actionReview.length + routeReview.length,
  };
  const sections = [
    "# Security Entrypoint Audit — OBSIDIAN NETWORK",
    "",
    `Generated: ${new Date().toISOString()}`,
    "Scope: source-only static inventory of Server Actions and Route Handlers under src/app.",
    "This report is not a runtime penetration test and does not prove business authorization or Hosted ACL state.",
    "",
    "## Summary",
    "",
    markdownTable(["Metric", "Count"], Object.entries(summary)),
    "",
    "## Server Actions",
    "",
    markdownTable(["File", "Action", "Static classification"], actionRows.map((row) => [row.file, row.name, row.classification])),
    "",
    "## Route Handlers",
    "",
    markdownTable(["File", "Method", "Static classification", "no-store marker"], routeRows.map((row) => [row.file, row.method, row.classification, row.noStore ? "present" : "not found"])),
    "",
    "## Manual review",
    "",
    actionReview.length || routeReview.length
      ? markdownTable(["Kind", "File", "Entrypoint"], [
          ...actionReview.map((row) => ["Server Action", row.file, row.name]),
          ...routeReview.map((row) => ["Route Handler", row.file, row.method]),
        ])
      : "No unclassified entrypoints were found by the current static rules. This does not replace human review.",
    "",
    "## Interpretation",
    "",
    "- `user-guarded` and `admin-guarded` mean a known server helper is called in the function body; the helper implementation must still be reviewed.",
    "- `manual-admin-guard` means the body contains session, expected-admin identity, and Platform Admin role checks.",
    "- `one-time-token` is the explicit account-deletion confirmation path, which relies on a one-way token hash and a single-use expiry check enforced either by the action or its atomic database claim RPC rather than an authenticated session.",
    "- `review` means the scanner did not recognize the source pattern; it is not automatically a vulnerability.",
    "- A `no-store` marker is detected textually in the route source and is not a response-level runtime assertion.",
    "",
  ];
  return { summary, actions: actionRows, routes: routeRows, markdown: sections.join("\n") };
}

async function main() {
  const args = process.argv.slice(2);
  const outputIndex = args.indexOf("--output");
  const report = await buildSecurityEntrypointReport();
  if (outputIndex >= 0 && args[outputIndex + 1]) {
    const outputPath = path.resolve(args[outputIndex + 1]);
    await writeFile(outputPath, report.markdown, "utf8");
    process.stdout.write(`Report: ${outputPath}\n`);
  } else {
    process.stdout.write(report.markdown);
  }
  process.stdout.write(`Server Actions: ${report.summary.serverActions}; Route Handlers: ${report.summary.routeHandlers}; Manual review: ${report.summary.reviewNeeded}\n`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((error) => {
    process.stderr.write(`${error instanceof Error ? error.stack : String(error)}\n`);
    process.exitCode = 1;
  });
}
