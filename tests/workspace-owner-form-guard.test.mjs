import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import test from "node:test";

const cssPath = fileURLToPath(
  new URL("../src/app/workspaces/%5BworkspaceId%5D/workspace.module.css", import.meta.url),
);
const css = readFileSync(cssPath, "utf8");
const marker = "OBSIDIAN NETWORK UI QUALITY V2.6 - OWNER FORM INTRINSIC WIDTH GUARD";
const patchIndex = css.indexOf(marker);
const patch = patchIndex >= 0 ? css.slice(patchIndex) : "";

test("Owner-only account cards and forms can shrink inside the mobile Workspace column", () => {
  assert.notEqual(patchIndex, -1, "V2.6 owner-form CSS marker must exist");
  assert.match(patch, /@media\s*\(max-width:\s*720px\)/);
  assert.match(patch, /\.mainColumn\s*>\s*:global\(\.account-card\)\s*\{[^}]*min-width:\s*0/);
  assert.match(patch, /:global\(\.auth-form\)\s*\{[^}]*grid-template-columns:\s*minmax\(0,\s*1fr\)[^}]*min-width:\s*0/);
  assert.match(patch, /:global\(\.auth-form\)\s*>\s*\*\s*\{[^}]*min-width:\s*0/);
});

test("Long member options cannot force the Owner transfer select beyond its card", () => {
  assert.match(patch, /:global\(\.auth-field\)\s+select[\s\S]*?\{[^}]*width:\s*100%[\s\S]*?min-width:\s*0[\s\S]*?max-width:\s*100%/);
  assert.match(patch, /:global\(\.confirm\)\s*\{[^}]*min-width:\s*0[^}]*overflow-wrap:\s*anywhere/);
  assert.match(patch, /\.auth-form\)\s*>\s*button[\s\S]*?max-width:\s*100%/);
});