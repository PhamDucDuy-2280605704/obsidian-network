import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (relativePath) => readFile(path.join(root, relativePath), "utf8");

test("Notification preferences có ranh giới loading riêng (hồi quy blocking-route Next.js 16)", async () => {
  const loading = await read("src/app/notifications/preferences/loading.tsx");
  assert.match(loading, /export default function/);
  // role="status" nằm trong PrivateLoading dùng chung (màn hình chờ có sẵn thanh điều hướng).
  assert.match(loading, /<PrivateLoading current="notifications"/);
  const shared = await read("src/components/private/private-loading.tsx");
  assert.match(shared, /role="status"/);
});
