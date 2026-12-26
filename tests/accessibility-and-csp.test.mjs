import test from "node:test";
import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (relativePath) => readFile(path.join(root, relativePath), "utf8");

async function walkTsx(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const full = path.join(directory, entry.name);
    if (entry.isDirectory()) files.push(...await walkTsx(full));
    else if (entry.isFile() && entry.name.endsWith(".tsx")) files.push(full);
  }
  return files;
}

test("global skip link points to a focusable main landmark", async () => {
  const layout = await read("src/app/layout.tsx");
  const css = await read("src/app/globals.css");
  assert.match(layout, /className="skip-link"\s+href="#main-content"/);
  assert.match(layout, /Bỏ qua đến nội dung chính/);
  assert.match(css, /\.skip-link:focus\s*\{/);
  assert.match(css, /\.skip-link\s*\{/);
});

test("every TSX main landmark has the shared skip target and can receive focus", async () => {
  const roots = ["src/app", "src/components"];
  let mainCount = 0;
  for (const relativeRoot of roots) {
    for (const file of await walkTsx(path.join(root, relativeRoot))) {
      const source = await readFile(file, "utf8");
      const tags = [...source.matchAll(/<main\b[^>]*>/g)].map((match) => match[0]);
      for (const tag of tags) {
        mainCount += 1;
        assert.match(tag, /id="main-content"/, `${path.relative(root, file)}: main needs main-content id`);
        assert.match(tag, /tabIndex=\{-1\}/, `${path.relative(root, file)}: main needs tabIndex -1`);
      }
    }
  }
  assert.ok(mainCount > 0, "expected at least one main landmark");
});

test("CSP is installed in report-only mode and not as an enforcing header", async () => {
  const config = await read("next.config.ts");
  assert.match(config, /key: "Content-Security-Policy-Report-Only"/);
  assert.match(config, /default-src 'self'/);
  assert.match(config, /object-src 'none'/);
  assert.match(config, /frame-ancestors 'none'/);
  assert.match(config, /bgmyndhwlkglqrvfunsx\.supabase\.co/);
  assert.doesNotMatch(config, /key: "Content-Security-Policy"\s*,/);
  assert.doesNotMatch(config, /unsafe-eval/);
});
