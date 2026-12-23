import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (relativePath) => readFile(path.join(root, relativePath), "utf8");

const FILES = [
  "src/app/account/deletion-request/page.tsx",
  "src/app/account/profile/page.tsx",
  "src/app/notifications/page.tsx",
  "src/app/notifications/preferences/page.tsx",
  "src/app/workspaces/page.tsx",
  "src/app/workspaces/[workspaceId]/page.tsx",
];

test("Gợi ý kỹ thuật (migration, RLS, Supabase Local) chỉ xuất hiện bên trong devHint", async () => {
  const helper = await read("src/lib/supabase/local.ts");
  assert.match(helper, /export function devHint\(localText: string, userText: string\): string/);
  assert.match(helper, /isLocalSupabase\(\) \? localText : userText/);

  const call = /devHint\(\s*"(?:[^"\\]|\\.)*"\s*,\s*"(?:[^"\\]|\\.)*"\s*,?\s*\)/g;
  for (const file of FILES) {
    const source = await read(file);
    assert.match(source, /import \{ devHint \} from "@\/lib\/supabase\/local";/, `${file} thiếu import devHint`);
    const outside = source
      .replace(call, "")
      .split("\n")
      .filter((line) => !line.trim().startsWith("//"))
      .join("\n");
    assert.doesNotMatch(outside, /Supabase Local|Module \d|migration/i, `${file} còn gợi ý kỹ thuật hiển thị cho người dùng`);
  }
});

test("Workspace chi tiết phân biệt lỗi dịch vụ với không tồn tại", async () => {
  const detail = await read("src/app/workspaces/[workspaceId]/page.tsx");
  assert.match(detail, /if \(workspaceError\) \{\s*return \(/);
  assert.match(detail, /role="alert"/);
  assert.match(detail, /if \(!workspace\) notFound\(\);/);
  assert.doesNotMatch(detail, /if \(workspaceError \|\| !workspace\) notFound\(\)/);
});
