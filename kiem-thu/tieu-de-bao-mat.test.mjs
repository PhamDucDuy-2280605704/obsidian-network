import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (relativePath) => readFile(path.join(root, relativePath), "utf8");

test("Header bảo mật nền cho mọi trang và không lộ X-Powered-By", async () => {
  const config = await read("next.config.ts");
  assert.match(config, /poweredByHeader: false/);
  assert.match(config, /source: "\/:path\*"/);
  for (const header of ["X-Content-Type-Options", "X-Frame-Options", "Referrer-Policy", "Permissions-Policy"]) {
    assert.ok(config.includes(`key: "${header}"`), `thiếu ${header}`);
  }
  assert.match(config, /key: "X-Frame-Options", value: "DENY"/);
  assert.match(config, /key: "X-Content-Type-Options", value: "nosniff"/);
});

test("Quy tắc riêng của trang lời mời được đặt sau quy tắc nền để được ưu tiên", async () => {
  const config = await read("next.config.ts");
  const base = config.indexOf('source: "/:path*"');
  const accept = config.indexOf('source: "/workspace-invitations/accept"');
  assert.ok(base >= 0 && accept > base);
  assert.match(config, /key: "Referrer-Policy", value: "no-referrer"/);
  assert.match(config, /private, no-store, max-age=0/);
});


test("Trang xác nhận xóa tài khoản không được lưu cache và không phát tán referrer", async () => {
  const config = await read("next.config.ts");
  const page = await read("src/app/confirm-deletion/page.tsx");
  const sourceMarker = 'source: "/confirm-deletion"';
  const routeStart = config.indexOf(sourceMarker);
  const routeEnd = config.indexOf("      },", routeStart);
  const routeBlock = config.slice(routeStart, routeEnd);

  assert.ok(routeStart >= 0, "confirmation route must have a dedicated header rule");
  assert.equal(config.split(sourceMarker).length - 1, 1, "confirmation route must be configured exactly once");
  for (const marker of [
    'key: "Referrer-Policy", value: "no-referrer"',
    'key: "Cache-Control", value: "private, no-store, max-age=0"',
    'key: "X-Robots-Tag", value: "noindex, nofollow, noarchive"',
  ]) {
    assert.ok(routeBlock.includes(marker), "confirmation route is missing " + marker);
  }
  assert.ok(page.includes("robots: { index: false }"));
  assert.ok(page.includes('referrer: "no-referrer"'));
});
