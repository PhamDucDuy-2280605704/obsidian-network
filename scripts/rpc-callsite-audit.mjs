import { readdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
async function walkSourceFiles(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  const results = [];
  for (const entry of entries) {
    if (["node_modules", ".next", ".git"].includes(entry.name)) continue;
    const absolute = path.join(directory, entry.name);
    if (entry.isDirectory()) results.push(...await walkSourceFiles(absolute));
    else if (/\.(?:[cm]?js|jsx|ts|tsx)$/.test(entry.name)) results.push(absolute);
  }
  return results;
}

function skipTrivia(source, start) {
  let index = start;
  while (index < source.length) {
    if (/\s/.test(source[index])) {
      index += 1;
      continue;
    }
    if (source.startsWith("//", index)) {
      const end = source.indexOf("\n", index + 2);
      index = end < 0 ? source.length : end + 1;
      continue;
    }
    if (source.startsWith("/*", index)) {
      const end = source.indexOf("*/", index + 2);
      index = end < 0 ? source.length : end + 2;
      continue;
    }
    break;
  }
  return index;
}

function parseFirstArgument(source, start) {
  const index = skipTrivia(source, start);
  const quote = source[index];
  if (quote === "'" || quote === '"') {
    let value = "";
    for (let cursor = index + 1; cursor < source.length; cursor += 1) {
      const char = source[cursor];
      if (char === "\\") {
        const next = source[cursor + 1];
        if (next === quote || next === "\\") value += next;
        else value += `\\${next ?? ""}`;
        cursor += 1;
      } else if (char === quote) {
        return { kind: "literal", value, end: cursor + 1 };
      } else {
        value += char;
      }
    }
    return { kind: "dynamic", value: "unterminated string literal", end: source.length };
  }

  if (quote === "`") {
    let value = "";
    let interpolated = false;
    for (let cursor = index + 1; cursor < source.length; cursor += 1) {
      const char = source[cursor];
      if (char === "\\") {
        value += source[cursor + 1] ?? "";
        cursor += 1;
      } else if (char === "`") {
        return interpolated
          ? { kind: "dynamic", value: "template interpolation", end: cursor + 1 }
          : { kind: "literal", value, end: cursor + 1 };
      } else if (char === "$" && source[cursor + 1] === "{") {
        interpolated = true;
      } else {
        value += char;
      }
    }
    return { kind: "dynamic", value: "unterminated template literal", end: source.length };
  }

  let depth = 0;
  let cursor = index;
  while (cursor < source.length) {
    const char = source[cursor];
    if (char === "(" || char === "[" || char === "{") depth += 1;
    else if (char === ")" || char === "]" || char === "}") {
      if (depth === 0) break;
      depth -= 1;
    } else if (char === "," && depth === 0) break;
    cursor += 1;
  }
  return { kind: "dynamic", value: source.slice(index, cursor).trim().slice(0, 100), end: cursor };
}

export function classifyRpcSource(filePath, source) {
  const normalized = filePath.replaceAll("\\", "/");
  const directive = source.replace(/^\uFEFF/, "").slice(0, 512);
  if (/^\s*["']use client["']\s*;?/m.test(directive)) return "client-component";
  if (/^\s*["']use server["']\s*;?/m.test(directive)) return "server-action-module";
  if (/\/route\.[cm]?[jt]sx?$/.test(normalized)) return "route-handler";
  if (/\/actions?\//.test(normalized)) return "server-action-module";
  if (/\/(?:page|layout|loading|error|not-found|template|default)\.[cm]?[jt]sx?$/.test(normalized)) return "server-component";
  if (normalized.includes("/lib/")) return "server-library";
  if (normalized.includes("/components/")) return "server-component-default";
  return "server-source-default";
}

export function parseRpcCallSites(source, filePath = "<fixture>") {
  const classification = classifyRpcSource(filePath, source);
  const pattern = /\.rpc\s*\(/g;
  const results = [];
  let match;
  while ((match = pattern.exec(source))) {
    const openIndex = pattern.lastIndex - 1;
    const firstArg = parseFirstArgument(source, openIndex + 1);
    const line = source.slice(0, match.index).split(/\r?\n/).length;
    if (firstArg.kind === "literal" && /^[A-Za-z_][A-Za-z0-9_]*$/.test(firstArg.value)) {
      results.push({
        kind: "literal",
        rpcName: firstArg.value.toLowerCase(),
        filePath,
        line,
        classification,
      });
    } else {
      results.push({
        kind: "dynamic",
        rpcName: null,
        expression: firstArg.value,
        filePath,
        line,
        classification,
      });
    }
  }
  return results;
}

function latestSecurityDefinerFunctions(definitions) {
  const latest = new Map();
  for (const fn of definitions) {
    if (fn.schema === "public" && fn.securityDefiner) latest.set(fn.key, fn);
  }
  return [...latest.values()];
}

function effectiveGrant(changes, key, role) {
  const permissions = new Map();
  for (const change of changes) {
    if (change.key !== key) continue;
    for (const grantedRole of change.roles) permissions.set(grantedRole, change.allowed);
  }
  if (permissions.has(role)) return permissions.get(role);
  if (permissions.has("PUBLIC")) return permissions.get("PUBLIC");
  return null;
}

export function buildRpcCallsiteReport(callsites, functions, aclChanges) {
  const clientCallsites = callsites.filter((site) => site.classification === "client-component");
  const dynamicCallsites = callsites.filter((site) => site.kind === "dynamic");
  const knownNames = new Set(functions.map((fn) => fn.name));
  const calledNames = new Set(callsites.filter((site) => site.kind === "literal").map((site) => site.rpcName));
  const callableAuthenticated = functions.filter((fn) => effectiveGrant(aclChanges, fn.key, "AUTHENTICATED") === true);
  const unmatchedCallsites = callsites.filter((site) => site.kind === "literal" && !knownNames.has(site.rpcName));
  const callableWithoutSourceCaller = callableAuthenticated.filter((fn) => !calledNames.has(fn.name));
  const categories = {
    "server-action-module": callsites.filter((site) => site.classification === "server-action-module").length,
    "route-handler": callsites.filter((site) => site.classification === "route-handler").length,
    "server-component": callsites.filter((site) => ["server-component", "server-component-default"].includes(site.classification)).length,
    "server-library": callsites.filter((site) => site.classification === "server-library").length,
    "server-source-default": callsites.filter((site) => site.classification === "server-source-default").length,
    "client-component": clientCallsites.length,
  };

  const lines = [
    "# Báo cáo RPC caller và trust boundary — OBSIDIAN NETWORK",
    "",
    `- Thời điểm tạo: ${new Date().toISOString()}`,
    "- Phạm vi: quét tĩnh `.rpc()` trong `src/` và đối chiếu tên RPC với public SECURITY DEFINER trong source migrations.",
    "- Không kết nối Supabase, không đọc `.env`, không gửi request mạng, không chạy SQL và không thay đổi source/database.",
    "- Phân loại file dựa trên directive/path Next.js; đây là tín hiệu tĩnh, không thay thế review runtime.",
    "",
    "## Tổng quan",
    "",
    `- Tổng \`.rpc()\` callsite: **${callsites.length}**`,
    `- Tên RPC literal duy nhất: **${calledNames.size}**`,
    `- Callsite trong file có ` + "`use client`" + `: **${clientCallsites.length}**`,
    `- Callsite có đối số động/không phải literal: **${dynamicCallsites.length}**`,
    `- Public SECURITY DEFINER callable bởi ` + "`authenticated`" + ` theo source ACL: **${callableAuthenticated.length}**`,
    `- Hàm callable nhưng không thấy tên trong \`.rpc()\` của \`src/\`: **${callableWithoutSourceCaller.length}**`,
    `- Caller không khớp public SECURITY DEFINER theo tên: **${unmatchedCallsites.length}**`,
    "",
    "### Phân loại callsite theo source file",
    "",
    "| Nhóm | Số callsite |",
    "|---|---:|",
    ...Object.entries(categories).map(([name, count]) => `| ${name} | ${count} |`),
    "",
    "## Danh sách callsite",
    "",
    "| RPC | File | Dòng | Phân loại | Đối chiếu migration |",
    "|---|---|---:|---|---|",
  ];

  for (const site of callsites) {
    const matchCount = functions.filter((fn) => fn.name === site.rpcName).length;
    const matchLabel = site.kind === "dynamic"
      ? `Động: ${site.expression}`
      : matchCount === 0 ? "Không thấy public SECURITY DEFINER cùng tên"
        : matchCount > 1 ? `Có ${matchCount} overload; cần đối chiếu signature`
          : "Khớp tên function";
    lines.push(`| ${site.rpcName ? `\`${site.rpcName}\`` : "(dynamic)"} | \`${site.filePath}\` | ${site.line} | ${site.classification} | ${matchLabel} |`);
  }

  lines.push("", "## Các điểm cần review", "");
  if (clientCallsites.length === 0) lines.push("- Không phát hiện `.rpc()` trong file có directive `use client`.");
  else for (const site of clientCallsites) lines.push(`- **Kiểm tra ranh giới client/server:** \`${site.filePath}:${site.line}\` gọi \`${site.rpcName ?? "RPC động"}\`.`);
  if (dynamicCallsites.length === 0) lines.push("- Không phát hiện `.rpc()` với đối số dynamic.");
  else for (const site of dynamicCallsites) lines.push(`- **Cần review thủ công RPC động:** \`${site.filePath}:${site.line}\` (${site.expression}).`);
  if (callableWithoutSourceCaller.length === 0) lines.push("- Không có public SECURITY DEFINER callable bởi authenticated bị thiếu caller trong source theo tên.");
  else for (const fn of callableWithoutSourceCaller) lines.push(`- **Chưa thấy caller trong src/:** \`${fn.signature}\` (không kết luận là không sử dụng; có thể được gọi từ bên ngoài hoặc wrapper động).`);
  if (unmatchedCallsites.length === 0) lines.push("- Mọi RPC literal đều khớp tên public SECURITY DEFINER trong source migrations.");
  else for (const site of unmatchedCallsites) lines.push(`- **Caller cần đối chiếu:** \`${site.rpcName}\` tại \`${site.filePath}:${site.line}\` (có thể là function không SECURITY DEFINER hoặc function ngoài tập migration hiện tại).`);
  lines.push(
    "",
    "## Giới hạn",
    "",
    "- Không suy ra authorization guard chỉ từ tên file, directive hoặc chuỗi helper. Phải đọc trọn Server Action/Route Handler, function body, RLS và SQL integration tests.",
    "- Caller matching theo tên không chứng minh function signature tương ứng; overload cần đối chiếu tham số và RPC argument object riêng.",
    "- `Không thấy caller` không tương đương unused hoặc quyền thừa. Không tự động revoke EXECUTE.",
    "- Báo cáo là static review source-only; không xác minh ACL live trên Supabase Hosted.",
    "",
    "**Không có thay đổi nào được áp dụng bởi báo cáo này.**",
    "",
  );

  return {
    markdown: lines.join("\n"),
    summary: {
      rpcCallsites: callsites.length,
      distinctRpcNames: calledNames.size,
      clientCallsites: clientCallsites.length,
      dynamicCallsites: dynamicCallsites.length,
      authenticatedCallableFunctions: callableAuthenticated.length,
      callableWithoutSourceCaller: callableWithoutSourceCaller.length,
      unmatchedCallsites: unmatchedCallsites.length,
    },
  };
}

export async function scanRpcCallsites(projectRoot) {
  const sourceRoot = path.join(projectRoot, "src");
  const sourceFiles = await walkSourceFiles(sourceRoot);
  const callsites = [];
  for (const absolute of sourceFiles) {
    const source = await readFile(absolute, "utf8");
    const relative = path.relative(projectRoot, absolute).replaceAll(path.sep, "/");
    callsites.push(...parseRpcCallSites(source, relative));
  }

  const migrationRoot = path.join(projectRoot, "supabase", "migrations");
  const migrationNames = (await readdir(migrationRoot)).filter((name) => name.endsWith(".sql")).sort();
  const { parseFunctionAclStatements, parseFunctionDefinitions } = await import("./security-definer-rpc-audit.mjs");
  const definitions = [];
  const aclChanges = [];
  for (const name of migrationNames) {
    const sql = await readFile(path.join(migrationRoot, name), "utf8");
    definitions.push(...parseFunctionDefinitions(sql, name));
    aclChanges.push(...parseFunctionAclStatements(sql));
  }

  const functions = latestSecurityDefinerFunctions(definitions);
  return buildRpcCallsiteReport(callsites, functions, aclChanges);
}

async function main(args) {
  const outputIndex = args.indexOf("--output");
  const outputPath = outputIndex >= 0 ? args[outputIndex + 1] : null;
  if (outputIndex >= 0 && (!outputPath || outputPath.startsWith("--"))) {
    throw new Error("Pass a file path after --output.");
  }
  const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
  const report = await scanRpcCallsites(projectRoot);
  if (outputPath) {
    await writeFile(path.resolve(outputPath), report.markdown, "utf8");
    process.stdout.write(`Saved report: ${path.resolve(outputPath)}\n`);
  } else {
    process.stdout.write(report.markdown);
  }
  process.stdout.write(`RPC callsite summary: ${JSON.stringify(report.summary)}\n`);
  if (report.summary.clientCallsites > 0 || report.summary.dynamicCallsites > 0) {
    process.stdout.write("REVIEW REQUIRED: inspect client-side or dynamic RPC callsites in the report.\n");
  }
}

const invokedPath = process.argv[1] ? path.resolve(process.argv[1]) : "";
if (invokedPath === fileURLToPath(import.meta.url)) {
  main(process.argv.slice(2)).catch((error) => {
    process.stderr.write(`RPC CALLSITE AUDIT FAILED: ${error instanceof Error ? error.message : String(error)}\n`);
    process.exitCode = 1;
  });
}
