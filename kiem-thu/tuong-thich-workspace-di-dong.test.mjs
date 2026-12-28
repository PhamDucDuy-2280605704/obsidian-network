import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (relativePath) => readFile(path.join(root, relativePath), "utf8");

test("Workspace mobile navigation uses a shrinkable two-column grid", async () => {
  const css = await read("src/app/workspaces/[workspaceId]/workspace.module.css");
  assert.match(css, /UI CONSOLIDATED RESPONSIVE RULES/);
  assert.match(css, /@media\s*\(max-width:\s*720px\)[\s\S]*?\.workspacePage\s+\.leftRail\s+\.railNav\s*\{[^}]*display:\s*grid/);
  assert.match(css, /grid-template-columns:\s*repeat\(2,\s*minmax\(0,\s*1fr\)\)/);
  assert.match(css, /overflow:\s*visible/);
  assert.match(css, /\.workspacePage\s+\.leftRail\s+\.railNav\s*>\s*\.railLink\s*\{[^}]*min-width:\s*0/);
  assert.match(css, /white-space:\s*normal/);
  assert.match(css, /overflow-wrap:\s*anywhere/);
});

test("Very narrow phones use a single-column Workspace navigation", async () => {
  const css = await read("src/app/workspaces/[workspaceId]/workspace.module.css");
  assert.match(css, /@media\s*\(max-width:\s*360px\)[\s\S]*?\.workspacePage\s+\.leftRail\s+\.railNav\s*\{[^}]*grid-template-columns:\s*minmax\(0,\s*1fr\)/);
});

test("Owner forms and long member options stay inside the mobile Workspace card", async () => {
  const css = await read("src/app/workspaces/[workspaceId]/workspace.module.css");
  assert.match(css, /\.mainColumn\s*>\s*:global\(\.account-card\)\s*\{[^}]*min-width:\s*0/);
  assert.match(css, /:global\(\.auth-form\)\s*\{[^}]*grid-template-columns:\s*minmax\(0,\s*1fr\)[^}]*min-width:\s*0/);
  assert.match(css, /:global\(\.auth-field\)\s+select[\s\S]*?\{[^}]*width:\s*100%[\s\S]*?min-width:\s*0[\s\S]*?max-width:\s*100%/);
  assert.match(css, /:global\(\.confirm\)\s*\{[^}]*min-width:\s*0[^}]*overflow-wrap:\s*anywhere/);
});
