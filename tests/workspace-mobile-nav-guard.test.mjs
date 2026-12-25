import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import test from "node:test";

const cssPath = fileURLToPath(
  new URL("../src/app/workspaces/%5BworkspaceId%5D/workspace.module.css", import.meta.url),
);

const css = readFileSync(cssPath, "utf8");
const marker = "OBSIDIAN NETWORK UI QUALITY V2.4 - MOBILE WORKSPACE NAV";
const patchIndex = css.indexOf(marker);
const patch = patchIndex >= 0 ? css.slice(patchIndex) : "";

test("Owner Workspace mobile navigation wraps instead of extending the document width", () => {
  assert.notEqual(patchIndex, -1, "V2.4 mobile navigation CSS marker must exist");
  assert.match(patch, /@media\s*\(max-width:\s*720px\)[\s\S]*?\.workspacePage\s+\.leftRail\s+\.railNav\s*\{[^}]*display:\s*grid/);
  assert.match(patch, /grid-template-columns:\s*repeat\(2,\s*minmax\(0,\s*1fr\)\)/);
  assert.match(patch, /overflow:\s*visible/);
  assert.match(patch, /\.workspacePage\s+\.leftRail\s+\.railNav\s*>\s*\.railLink\s*\{[^}]*min-width:\s*0/);
  assert.match(patch, /white-space:\s*normal/);
  assert.match(patch, /overflow-wrap:\s*anywhere/);
});

test("Very narrow phones use a single-column Workspace navigation", () => {
  assert.match(patch, /@media\s*\(max-width:\s*360px\)[\s\S]*?\.workspacePage\s+\.leftRail\s+\.railNav\s*\{[^}]*grid-template-columns:\s*minmax\(0,\s*1fr\)/);
});