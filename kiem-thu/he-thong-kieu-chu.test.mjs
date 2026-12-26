import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (relativePath) => readFile(path.join(root, relativePath), "utf8");

test("root layout loads the unified typography stylesheet after the existing global stylesheet", async () => {
  const layout = await read("src/app/layout.tsx");
  assert.match(layout, /import "\.\/globals\.css";\s*import "\.\/typography\.css";/);
  assert.match(layout, /<html lang="vi"/);
});

test("typography defines the agreed font stack, scale and weights", async () => {
  const css = await read("src/app/typography.css");
  for (const token of [
    "--on-size-caption: 13px",
    "--on-size-support: 15px",
    "--on-size-body: 17px",
    "--on-size-card-title: 20px",
    "--on-size-panel-title: 22px",
    "--on-weight-regular: 400",
    "--on-weight-medium: 500",
    "--on-weight-semibold: 600",
    "--on-weight-bold: 700",
  ]) {
    assert.ok(css.includes(token), `missing token: ${token}`);
  }
  assert.match(css, /"Segoe UI Variable", "Segoe UI", Arial, sans-serif/);
  assert.match(css, /html,\s*body,\s*body\s*\*/);
  assert.match(css, /font-size: var\(--on-size-body\) !important/);
});
