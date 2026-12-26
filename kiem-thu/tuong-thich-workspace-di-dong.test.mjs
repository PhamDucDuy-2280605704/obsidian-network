import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const cssPath = fileURLToPath(
  new URL("../src/app/workspaces/%5BworkspaceId%5D/workspace.module.css", import.meta.url),
);
const css = readFileSync(cssPath, "utf8");

const navMarker = "OBSIDIAN NETWORK UI QUALITY V2.4 - MOBILE WORKSPACE NAV";
const navIndex = css.indexOf(navMarker);
const navPatch = navIndex >= 0 ? css.slice(navIndex) : "";

const formMarker = "OBSIDIAN NETWORK UI QUALITY V2.6 - OWNER FORM INTRINSIC WIDTH GUARD";
const formIndex = css.indexOf(formMarker);
const formPatch = formIndex >= 0 ? css.slice(formIndex) : "";

test("Owner Workspace mobile navigation wraps instead of extending document width", () => {
  assert.notEqual(navIndex, -1, "V2.4 mobile navigation CSS marker must exist");
  assert.match(navPatch, /@media\s*\(max-width:\s*720px\)[\s\S]*?\.workspacePage\s+\.leftRail\s+\.railNav\s*\{[^}]*display:\s*grid/);
  assert.match(navPatch, /grid-template-columns:\s*repeat\(2,\s*minmax\(0,\s*1fr\)\)/);
  assert.match(navPatch, /overflow:\s*visible/);
  assert.match(navPatch, /\.workspacePage\s+\.leftRail\s+\.railNav\s*>\s*\.railLink\s*\{[^}]*min-width:\s*0/);
  assert.match(navPatch, /white-space:\s*normal/);
  assert.match(navPatch, /overflow-wrap:\s*anywhere/);
});

test("Very narrow phones use a single-column Workspace navigation", () => {
  assert.match(navPatch, /@media\s*\(max-width:\s*360px\)[\s\S]*?\.workspacePage\s+\.leftRail\s+\.railNav\s*\{[^}]*grid-template-columns:\s*minmax\(0,\s*1fr\)/);
});

test("Owner forms can shrink inside the mobile Workspace column", () => {
  assert.notEqual(formIndex, -1, "V2.6 owner-form CSS marker must exist");
  assert.match(formPatch, /@media\s*\(max-width:\s*720px\)/);
  assert.match(formPatch, /\.mainColumn\s*>\s*:global\(\.account-card\)\s*\{[^}]*min-width:\s*0/);
  assert.match(formPatch, /:global\(\.auth-form\)\s*\{[^}]*grid-template-columns:\s*minmax\(0,\s*1fr\)[^}]*min-width:\s*0/);
  assert.match(formPatch, /:global\(\.auth-form\)\s*>\s*\*\s*\{[^}]*min-width:\s*0/);
});

test("Long member options cannot force the Owner transfer select beyond its card", () => {
  assert.match(formPatch, /:global\(\.auth-field\)\s+select[\s\S]*?\{[^}]*width:\s*100%[\s\S]*?min-width:\s*0[\s\S]*?max-width:\s*100%/);
  assert.match(formPatch, /:global\(\.confirm\)\s*\{[^}]*min-width:\s*0[^}]*overflow-wrap:\s*anywhere/);
  assert.match(formPatch, /\.auth-form\)\s*>\s*button[\s\S]*?max-width:\s*100%/);
});
