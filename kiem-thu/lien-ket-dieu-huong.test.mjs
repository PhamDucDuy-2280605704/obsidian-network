import test from "node:test";
import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

async function walk(dir) {
  const entries = await readdir(dir, { withFileTypes: true });
  const files = await Promise.all(entries.map((entry) => {
    const full = path.join(dir, entry.name);
    return entry.isDirectory() ? walk(full) : [full];
  }));
  return files.flat();
}

// Chuyển file page.tsx / route.ts trong src/app thành regex khớp đường dẫn thật (segment [x] khớp một đoạn bất kỳ).
async function appRoutePatterns() {
  const appDir = path.join(root, "src/app");
  const files = await walk(appDir);
  return files
    .filter((file) => /[\\/](page\.tsx|route\.ts)$/.test(file))
    .map((file) => {
      const dir = path.relative(appDir, path.dirname(file)).split(path.sep).filter(Boolean);
      const source = `/${dir.join("/")}`;
      const regex = new RegExp(`^${source.replace(/\[[^\]]+\]/g, "[^/]+")}/?$`);
      return { source, regex };
    });
}

const LINK_PATTERNS = [
  /href=\{?\s*[`"'](\/[^`"']*)[`"']/g,
  /redirect\(\s*[`"'](\/[^`"']*)[`"']/g,
  /router\.(?:push|replace)\(\s*[`"'](\/[^`"']*)[`"']/g,
];

function normalize(raw) {
  const withoutDynamic = raw.replace(/\$\{[^}]*\}/g, "x");
  const pathname = withoutDynamic.split("#")[0].split("?")[0];
  return pathname === "" ? "/" : pathname;
}

async function collectInternalLinks() {
  const files = (await walk(path.join(root, "src"))).filter((file) => /\.(ts|tsx)$/.test(file));
  const links = [];
  for (const file of files) {
    const relative = path.relative(root, file).split(path.sep).join("/");
    // mailer.ts dựng HTML email với URL tuyệt đối từ biến môi trường, không phải route nội bộ tĩnh.
    if (relative === "src/lib/workspaces/mailer.ts") continue;
    const source = await readFile(file, "utf8");
    for (const pattern of LINK_PATTERNS) {
      for (const match of source.matchAll(pattern)) {
        links.push({ file: relative, raw: match[1], pathname: normalize(match[1]) });
      }
    }
  }
  return links;
}

test("mọi href/redirect nội bộ trong src trỏ tới route thật", async () => {
  const routes = await appRoutePatterns();
  const links = await collectInternalLinks();
  assert.ok(routes.length >= 15, `route inventory quá ít: ${routes.length}`);
  assert.ok(links.length >= 40, `quét được quá ít link (${links.length}), regex có thể đã hỏng`);
  const broken = links.filter((link) => !routes.some((route) => route.regex.test(link.pathname)));
  assert.deepEqual(
    broken.map((link) => `${link.file}: ${link.raw}`),
    [],
    "có liên kết nội bộ trỏ tới route không tồn tại",
  );
});

test("route inventory gồm các route cốt lõi của luồng auth và khu vực private", async () => {
  const routes = (await appRoutePatterns()).map((route) => route.source);
  for (const expected of ["/", "/login", "/register", "/auth/callback", "/dashboard", "/workspaces", "/workspaces/[workspaceId]", "/notifications", "/notifications/preferences", "/account/profile", "/workspace-invitations/accept"]) {
    assert.ok(routes.includes(expected), `thiếu route ${expected}`);
  }
});
