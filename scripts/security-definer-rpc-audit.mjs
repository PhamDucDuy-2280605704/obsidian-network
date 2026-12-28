import { readdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const IDENTIFIER = String.raw`(?:"?[A-Za-z_][A-Za-z0-9_$]*"?\.)?"?[A-Za-z_][A-Za-z0-9_$]*"?`;

function normalizeIdentifier(value) {
  return value.replaceAll('"', "").toLowerCase();
}

function findMatchingParen(source, openIndex) {
  let depth = 0;
  let quote = null;
  let lineComment = false;
  let blockComment = false;

  for (let index = openIndex; index < source.length; index += 1) {
    const char = source[index];
    const next = source[index + 1];

    if (lineComment) {
      if (char === "\n") lineComment = false;
      continue;
    }
    if (blockComment) {
      if (char === "*" && next === "/") {
        blockComment = false;
        index += 1;
      }
      continue;
    }
    if (quote === "'") {
      if (char === "'" && next === "'") {
        index += 1;
      } else if (char === "'") {
        quote = null;
      }
      continue;
    }
    if (quote === '"') {
      if (char === '"' && next === '"') {
        index += 1;
      } else if (char === '"') {
        quote = null;
      }
      continue;
    }
    if (char === "-" && next === "-") {
      lineComment = true;
      index += 1;
      continue;
    }
    if (char === "/" && next === "*") {
      blockComment = true;
      index += 1;
      continue;
    }
    if (char === "'") {
      quote = "'";
      continue;
    }
    if (char === '"') {
      quote = '"';
      continue;
    }
    if (char === "(") depth += 1;
    if (char === ")") {
      depth -= 1;
      if (depth === 0) return index;
    }
  }
  return -1;
}

function splitTopLevel(value) {
  const parts = [];
  let start = 0;
  let depth = 0;
  let quote = null;

  for (let index = 0; index < value.length; index += 1) {
    const char = value[index];
    const next = value[index + 1];
    if (quote === "'") {
      if (char === "'" && next === "'") index += 1;
      else if (char === "'") quote = null;
      continue;
    }
    if (quote === '"') {
      if (char === '"' && next === '"') index += 1;
      else if (char === '"') quote = null;
      continue;
    }
    if (char === "'") quote = "'";
    else if (char === '"') quote = '"';
    else if (char === "(") depth += 1;
    else if (char === ")") depth -= 1;
    else if (char === "," && depth === 0) {
      parts.push(value.slice(start, index).trim());
      start = index + 1;
    }
  }
  const finalPart = value.slice(start).trim();
  if (finalPart) parts.push(finalPart);
  return parts;
}

const KNOWN_TYPE_STARTS = new Set([
  "uuid", "text", "integer", "int", "int2", "int4", "int8", "bigint", "smallint",
  "boolean", "bool", "timestamp", "timestamptz", "date", "time", "timetz", "interval",
  "json", "jsonb", "numeric", "decimal", "real", "double", "float", "varchar",
  "character", "char", "bytea", "record", "void", "oid", "name", "pg_catalog",
]);

function normalizeArgumentType(argument) {
  let value = argument.trim().replace(/\s+DEFAULT\s+[\s\S]*$/i, "");
  value = value.replace(/^(INOUT|IN|OUT|VARIADIC)\s+/i, "");
  const tokens = value.split(/\s+/);
  if (tokens.length > 1 && !KNOWN_TYPE_STARTS.has(tokens[0].replaceAll('"', "").toLowerCase())) {
    value = tokens.slice(1).join(" ");
  }
  return value.replace(/\s+/g, " ").trim().toLowerCase();
}

function functionKey(name, argumentsText) {
  const types = splitTopLevel(argumentsText).map(normalizeArgumentType).filter(Boolean);
  return `${normalizeIdentifier(name)}(${types.join(",")})`;
}

export function parseFunctionDefinitions(sql, migration = "<fixture>") {
  const functions = [];
  const createPattern = new RegExp(String.raw`\bCREATE\s+(?:OR\s+REPLACE\s+)?FUNCTION\s+(${IDENTIFIER})\s*\(`, "gi");
  let match;

  while ((match = createPattern.exec(sql))) {
    const name = match[1];
    const openParen = createPattern.lastIndex - 1;
    const closeParen = findMatchingParen(sql, openParen);
    if (closeParen < 0) continue;

    const asPattern = /\bAS\s+(\$[A-Za-z_0-9]*\$)/gi;
    asPattern.lastIndex = closeParen + 1;
    const asMatch = asPattern.exec(sql);
    if (!asMatch) continue;

    const dollarTag = asMatch[1];
    const bodyStart = asPattern.lastIndex;
    const bodyEnd = sql.indexOf(dollarTag, bodyStart);
    if (bodyEnd < 0) continue;

    const header = sql.slice(match.index, asMatch.index);
    const body = sql.slice(bodyStart, bodyEnd);
    const [schema, functionName] = normalizeIdentifier(name).includes(".")
      ? normalizeIdentifier(name).split(".")
      : ["public", normalizeIdentifier(name)];

    functions.push({
      key: functionKey(name, sql.slice(openParen + 1, closeParen)),
      schema,
      name: functionName,
      signature: `${schema}.${functionName}(${splitTopLevel(sql.slice(openParen + 1, closeParen)).map(normalizeArgumentType).filter(Boolean).join(", ")})`,
      migration,
      securityDefiner: /\bSECURITY\s+DEFINER\b/i.test(header),
      emptySearchPath: /\bSET\s+search_path\s*(?:=|TO)\s*''/i.test(header),
      hasSearchPathSetting: /\bSET\s+search_path\b/i.test(header),
      authGuardHints: [...new Set([
        ...( /\bauth\.uid\s*\(/i.test(body) ? ["auth.uid()"] : [] ),
        ...( /\bauth\.role\s*\(/i.test(body) ? ["auth.role()"] : [] ),
        ...( /\bprivate\.require_platform_admin\s*\(/i.test(body) ? ["private.require_platform_admin()"] : [] ),
        ...( /\bprivate\.is_platform_admin\s*\(/i.test(body) ? ["private.is_platform_admin()"] : [] ),
        ...( /\bprivate\.current_workspace_role\s*\(/i.test(body) ? ["private.current_workspace_role()"] : [] ),
        ...( /\bcurrent_user_is_platform_admin\s*\(/i.test(body) ? ["current_user_is_platform_admin()"] : [] ),
      ])],
    });

    createPattern.lastIndex = bodyEnd + dollarTag.length;
  }
  return functions;
}

function parseFunctionSignatureAt(statement, startIndex) {
  const remaining = statement.slice(startIndex);
  const leadingWhitespace = remaining.length - remaining.trimStart().length;
  const nameMatch = new RegExp(String.raw`^(${IDENTIFIER})\s*\(`, "i").exec(remaining.trimStart());
  if (!nameMatch) return null;
  const name = nameMatch[1];
  const openParen = startIndex + leadingWhitespace + nameMatch[0].lastIndexOf("(");
  const closeParen = findMatchingParen(statement, openParen);
  if (closeParen < 0) return null;
  return {
    key: functionKey(name, statement.slice(openParen + 1, closeParen)),
    end: closeParen + 1,
  };
}

export function parseFunctionAclStatements(sql) {
  const changes = [];
  const statementPattern = /\b(GRANT|REVOKE)\b[\s\S]*?;/gi;
  let statementMatch;

  while ((statementMatch = statementPattern.exec(sql))) {
    const statement = statementMatch[0];
    if (!/\bON\s+FUNCTION\b/i.test(statement)) continue;
    const action = statement.match(/^\s*(GRANT|REVOKE)\b/i)?.[1]?.toUpperCase();
    const privilegeMatch = statement.match(/^\s*(?:GRANT|REVOKE)\s+([\s\S]*?)\s+ON\s+FUNCTION\b/i);
    const privilege = privilegeMatch?.[1]?.trim().toUpperCase() ?? "";
    const functionStart = statement.search(/\bFUNCTION\b/i) + "FUNCTION".length;
    const parsed = parseFunctionSignatureAt(statement, functionStart);
    if (!parsed) continue;
    const rolePattern = action === "GRANT" ? /\bTO\s+([\s\S]*);$/i : /\bFROM\s+([\s\S]*);$/i;
    const roleMatch = rolePattern.exec(statement);
    if (!roleMatch) continue;
    const roles = splitTopLevel(roleMatch[1]).map((role) => role.replaceAll('"', "").trim().toUpperCase()).filter(Boolean);
    const executePrivilege = privilege.includes("EXECUTE") || privilege.includes("ALL");
    if (!executePrivilege) continue;
    changes.push({
      key: parsed.key,
      action,
      roles,
      allowed: action === "GRANT",
      statement: statement.replace(/\s+/g, " ").trim(),
    });
  }
  return changes;
}

function walkSourceFiles(directory) {
  return readdir(directory, { withFileTypes: true }).then(async (entries) => {
    const results = [];
    for (const entry of entries) {
      const absolute = path.join(directory, entry.name);
      if (entry.isDirectory()) {
        if (["node_modules", ".next", ".git"].includes(entry.name)) continue;
        results.push(...await walkSourceFiles(absolute));
      } else if (/\.(?:[cm]?js|jsx|ts|tsx)$/.test(entry.name)) {
        results.push(absolute);
      }
    }
    return results;
  });
}

async function collectRpcCallers(sourceRoot) {
  const callers = new Map();
  let files = [];
  try {
    files = await walkSourceFiles(sourceRoot);
  } catch (error) {
    if (error?.code !== "ENOENT") throw error;
  }

  for (const file of files) {
    const source = await readFile(file, "utf8");
    const pattern = /\.rpc\s*\(\s*["']([A-Za-z_][A-Za-z0-9_]*)["']/g;
    let match;
    while ((match = pattern.exec(source))) {
      const rpcName = match[1].toLowerCase();
      if (!callers.has(rpcName)) callers.set(rpcName, new Set());
      callers.get(rpcName).add(path.relative(path.dirname(sourceRoot), file).replaceAll(path.sep, "/"));
    }
  }
  return callers;
}

function effectiveGrant(acl, role) {
  if (!acl) return null;
  return acl.get(role) === true || acl.get("PUBLIC") === true;
}

function escapeTableCell(value) {
  return String(value ?? "").replaceAll("|", "\\|").replace(/\r?\n/g, " ");
}

export function buildRpcAuditReport(functions, aclChanges, callers = new Map()) {
  const latestFunctions = new Map();
  for (const fn of functions) latestFunctions.set(fn.key, fn);

  const acl = new Map();
  for (const change of aclChanges) {
    if (!acl.has(change.key)) acl.set(change.key, new Map());
    const roles = acl.get(change.key);
    for (const role of change.roles) roles.set(role, change.allowed);
  }

  const publicFunctions = [...latestFunctions.values()].filter((fn) => fn.schema === "public" && fn.securityDefiner)
    .sort((a, b) => a.name.localeCompare(b.name) || a.signature.localeCompare(b.signature));
  const privateFunctions = [...latestFunctions.values()].filter((fn) => fn.schema !== "public" && fn.securityDefiner);
  const authenticatedCallable = publicFunctions.filter((fn) => effectiveGrant(acl.get(fn.key), "AUTHENTICATED") === true);
  const anonCallable = publicFunctions.filter((fn) => effectiveGrant(acl.get(fn.key), "ANON") === true);
  const publicCallable = publicFunctions.filter((fn) => effectiveGrant(acl.get(fn.key), "PUBLIC") === true);
  const searchPathPinned = publicFunctions.filter((fn) => fn.emptySearchPath);
  const unknownAcl = publicFunctions.filter((fn) => !acl.has(fn.key));

  const lines = [
    "# Báo cáo rà soát RPC SECURITY DEFINER — OBSIDIAN NETWORK",
    "",
    `- Thời điểm tạo: ${new Date().toISOString()}`,
    "- Phạm vi: đọc tĩnh các migration SQL hiện có và caller trong `src/`.",
    "- Không kết nối Supabase, không đọc `.env`, không thay đổi database/grants/RLS/Auth, không gửi request mạng.",
    "- Đây là inventory từ source migration, **không phải** xác minh ACL trên Supabase Hosted hoặc kết luận pentest.",
    "",
    "## Tổng quan",
    "",
    `- Public SECURITY DEFINER functions (latest source definition by signature): **${publicFunctions.length}**`,
    `- Private/internal SECURITY DEFINER functions (latest source definition by signature): **${privateFunctions.length}**`,
    `- Public functions with empty ` + "`search_path`" + `: **${searchPathPinned.length}/${publicFunctions.length}**`,
    `- Functions callable by ` + "`authenticated`" + ` (direct or inherited via PUBLIC): **${authenticatedCallable.length}**`,
    `- Functions callable by ` + "`anon`" + ` (direct or inherited via PUBLIC): **${anonCallable.length}**`,
    `- Functions granted EXECUTE to ` + "`PUBLIC`" + `: **${publicCallable.length}**`,
    `- Functions with no explicit per-function ACL statement found: **${unknownAcl.length}**`,
    "",
    "## Danh sách public SECURITY DEFINER",
    "",
    "| RPC | Migration định nghĩa mới nhất | search_path rỗng | authenticated | anon | service_role | Dấu hiệu guard trong thân hàm | Caller trong src |",
    "|---|---|---:|---:|---:|---:|---|---|",
  ];

  for (const fn of publicFunctions) {
    const functionAcl = acl.get(fn.key);
    const authenticated = effectiveGrant(functionAcl, "AUTHENTICATED");
    const anon = effectiveGrant(functionAcl, "ANON");
    const serviceRole = effectiveGrant(functionAcl, "SERVICE_ROLE");
    const callerFiles = [...(callers.get(fn.name) ?? [])].sort();
    const guard = fn.authGuardHints.length ? fn.authGuardHints.join(", ") : "Không phát hiện token guard phổ biến — cần đọc thủ công";
    const format = (value) => value === null ? "Chưa xác định" : value ? "Có" : "Không";
    lines.push(`| \`${escapeTableCell(fn.signature)}\` | \`${escapeTableCell(fn.migration)}\` | ${fn.emptySearchPath ? "Có" : "Không"} | ${format(authenticated)} | ${format(anon)} | ${format(serviceRole)} | ${escapeTableCell(guard)} | ${escapeTableCell(callerFiles.join(", ") || "Không thấy caller trong src/")} |`);
  }

  lines.push(
    "",
    "## Cách đọc kết quả",
    "",
    "1. `authenticated = Có` có nghĩa source migrations thể hiện EXECUTE trực tiếp hoặc được kế thừa qua `PUBLIC`; điều này **không** chứng minh RPC thiếu authorization guard.",
    "2. Dấu hiệu guard chỉ là gợi ý regex (`auth.uid()`, helper Platform Admin/Workspace); phải đọc toàn bộ thân hàm và caller để kết luận.",
    "3. `Chưa xác định` có nghĩa không tìm thấy GRANT/REVOKE per-function đủ rõ trong source migration; không được hiểu là deny.",
    "4. Private helper functions được đếm riêng và không được gộp vào bảng public RPC.",
    "5. Đối chiếu live ACL/roles phải là bước riêng, read-only, có project/target xác định. Không chạy revoke hàng loạt dựa trên báo cáo này.",
    "",
    "## Đề xuất review thủ công",
    "",
    "- Ưu tiên các hàm `authenticated = Có` nhưng không có caller trong `src/`, hoặc không phát hiện guard token phổ biến.",
    "- Kiểm tra quyền trên từng function signature, không chỉ theo tên hàm; PostgreSQL overloads có ACL riêng.",
    "- Xác minh các thay đổi ACL cuối cùng với catalog Hosted bằng truy vấn chỉ đọc trước khi đề xuất thay đổi quyền.",
    "",
    "**Không có thay đổi nào được áp dụng bởi báo cáo này.**",
    "",
  );
  return {
    markdown: lines.join("\n"),
    summary: {
      publicSecurityDefiner: publicFunctions.length,
      privateSecurityDefiner: privateFunctions.length,
      emptySearchPath: searchPathPinned.length,
      authenticatedCallable: authenticatedCallable.length,
      anonCallable: anonCallable.length,
      publicCallable: publicCallable.length,
      unknownAcl: unknownAcl.length,
    },
    functions: publicFunctions,
  };
}

export async function scanRepository(projectRoot) {
  const migrationRoot = path.join(projectRoot, "supabase", "migrations");
  const migrationNames = (await readdir(migrationRoot))
    .filter((name) => name.endsWith(".sql"))
    .sort((a, b) => a.localeCompare(b));
  const definitions = [];
  const aclChanges = [];

  for (const name of migrationNames) {
    const sql = await readFile(path.join(migrationRoot, name), "utf8");
    definitions.push(...parseFunctionDefinitions(sql, name));
    aclChanges.push(...parseFunctionAclStatements(sql));
  }

  const sourceRoot = path.join(projectRoot, "src");
  const callers = await collectRpcCallers(sourceRoot);
  return buildRpcAuditReport(definitions, aclChanges, callers);
}

async function main(args) {
  const outputFlag = args.indexOf("--output");
  const outputPath = outputFlag >= 0 ? args[outputFlag + 1] : null;
  if (outputFlag >= 0 && (!outputPath || outputPath.startsWith("--"))) {
    throw new Error("Cần truyền đường dẫn sau --output.");
  }

  const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
  const result = await scanRepository(projectRoot);
  if (outputPath) {
    await writeFile(path.resolve(outputPath), result.markdown, "utf8");
    process.stdout.write(`Đã lưu báo cáo: ${path.resolve(outputPath)}\n`);
    process.stdout.write(`RPC audit summary: ${JSON.stringify(result.summary)}\n`);
  } else {
    process.stdout.write(`${result.markdown}`);
  }
}

const invokedPath = process.argv[1] ? path.resolve(process.argv[1]) : "";
if (invokedPath === fileURLToPath(import.meta.url)) {
  main(process.argv.slice(2)).catch((error) => {
    process.stderr.write(`RPC SECURITY AUDIT FAILED: ${error instanceof Error ? error.message : String(error)}\n`);
    process.exitCode = 1;
  });
}
