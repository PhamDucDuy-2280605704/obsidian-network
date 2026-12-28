import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (relativePath) => readFile(path.join(root, relativePath), "utf8");

test("root layout loads the shared stylesheets in deterministic order", async () => {
  const layout = await read("src/app/layout.tsx");
  assert.match(layout, /import "\.\/globals\.css";\s*import "\.\/typography\.css";\s*import "\.\/ui-foundation\.css";/);
  assert.match(layout, /<html lang="vi"/);
});

test("typography defines the shared semantic tokens without global class-wildcard overrides", async () => {
  const css = await read("src/app/typography.css");
  for (const token of [
    "--on-size-caption: 13px",
    "--on-size-support: 15px",
    "--on-size-body: 16px",
    "--on-size-card-title: 18px",
    "--on-size-panel-title: 22px",
    "--on-weight-regular: 400",
    "--on-weight-medium: 500",
    "--on-weight-semibold: 600",
    "--on-weight-bold: 700",
  ]) assert.ok(css.includes(token), `missing token: ${token}`);
  assert.match(css, /"Segoe UI Variable", "Segoe UI", Arial, sans-serif/);
  assert.doesNotMatch(css, /body\s*\[class\]\s*p|body\s*\*\s*\{/);
  assert.doesNotMatch(css, /!important/);
});

test("shared foundation gives keyboard focus and disabled controls explicit states", async () => {
  const css = await read("src/app/ui-foundation.css");
  assert.match(css, /:focus-visible\s*\{[^}]*outline:\s*2px/s);
  assert.match(css, /button:disabled/);
  assert.match(css, /overscroll-behavior-inline:\s*contain/);
  const layout = await read("src/app/layout.tsx");
  assert.match(layout, /ui-foundation\.css/);
});
