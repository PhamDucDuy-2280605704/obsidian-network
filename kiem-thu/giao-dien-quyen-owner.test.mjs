import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { test } from "node:test";

const root = process.cwd();

test("Owner is required to see all four Owner-only Workspace sections", async () => {
  const script = await readFile(path.join(root, "scripts/permission-matrix-e2e.mjs"), "utf8");
  const page = await readFile(path.join(root, "src/app/workspaces/[workspaceId]/page.tsx"), "utf8");

  assert.match(script, /const ownerSections = \["#workspace-settings", "#workspace-invitations", "#workspace-ownership", "#workspace-lifecycle"\];/);
  assert.match(script, /if \(key === "owner"\) \{\s*assert\.equal\(count, 1,/);
  assert.doesNotMatch(script, /if \(key === "owner" && \["#workspace-settings", "#workspace-invitations", "#workspace-lifecycle"\]\.includes\(selector\)\)/);

  assert.match(page, /isOwner && workspace\.status === "active" && selectableMembers\.length > 0 && \(/);
});
