import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const pagePath = fileURLToPath(new URL("../src/app/workspaces/%5BworkspaceId%5D/projects/%5BprojectId%5D/page.tsx", import.meta.url));
const cssPath = fileURLToPath(new URL("../src/app/workspaces/%5BworkspaceId%5D/projects/%5BprojectId%5D/project.module.css", import.meta.url));
const page = readFileSync(pagePath, "utf8");
const css = readFileSync(cssPath, "utf8");

test("Completed Project gives Owner a visible reactivation action in the main board notice", () => {
  assert.match(page, /Project đã hoàn thành/);
  assert.match(page, /Các thao tác lưu trữ hoặc khôi phục Task đang bị khóa/);
  assert.match(page, /ProjectReactivationAction expectedUserId=\{user\.id\}/);
  assert.match(page, /Tiếp tục quản lý công việc/);
  assert.match(page, /Chuyển Project về “Đang thực hiện”/);
  assert.match(page, /isOwner && workspace\.status === "active"/);
});

test("Completed Project archive view gives Owner the same direct reactivation action", () => {
  assert.match(page, /showingArchived && isOwner && workspace\.status === "active" && project\.status === "completed"/);
  assert.match(page, /Task lưu trữ chưa thể khôi phục khi Project đã hoàn thành/);
});

test("Reactivation form uses the existing owner-guarded Server Action and preserves Project fields", () => {
  const start = page.indexOf("function ProjectReactivationAction");
  const end = page.indexOf("async function ProjectDetailContent", start);
  assert.ok(start >= 0 && end > start, "reactivation form component must exist before page rendering");
  const form = page.slice(start, end);
  assert.match(form, /action=\{updateWorkspaceProjectAction\}/);
  for (const field of ["expected_user_id", "workspace_id", "project_id", "name", "description", "due_date"]) {
    assert.match(form, new RegExp(`name="${field}"`), `${field} must be preserved`);
  }
  assert.match(form, /name="status" value="active"/);
  assert.match(form, /className=\{styles\.projectReactivateButton\}/);
});

test("Reactivation action is outside the board heading and cannot be used by Member or Viewer UI", () => {
  const boardStart = page.indexOf('<div className={styles.boardHeading}>');
  assert.ok(boardStart > 0, "board heading must exist");
  assert.doesNotMatch(page.slice(boardStart), /ProjectReactivationAction/);
  assert.match(page, /isOwner && workspace\.status === "active"/);
  assert.match(page, /Chỉ Owner của Workspace có thể mở lại Project; công việc hiện ở chế độ chỉ xem/);
});

test("Reactivation notice has clear responsive styling", () => {
  for (const selector of [".projectReactivateNotice", ".projectReactivateForm", ".projectReactivateButton"]) {
    assert.ok(css.includes(selector), `Missing CSS selector ${selector}`);
  }
});
