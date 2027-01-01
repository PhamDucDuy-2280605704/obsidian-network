import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const pagePath = fileURLToPath(new URL("../src/app/workspaces/%5BworkspaceId%5D/projects/%5BprojectId%5D/page.tsx", import.meta.url));
const cssPath = fileURLToPath(new URL("../src/app/workspaces/%5BworkspaceId%5D/projects/%5BprojectId%5D/project.module.css", import.meta.url));
const page = readFileSync(pagePath, "utf8");
const css = readFileSync(cssPath, "utf8");

test("Task completion and archiving remain separate actions", () => {
  assert.match(page, /✓ Đã xong/);
  assert.match(page, /Lưu trữ khỏi bảng/);
  assert.match(page, /Hoàn thành là trạng thái công việc; lưu trữ là thao tác riêng/);
  assert.match(page, /name="confirm_archive"[^>]*required/);
  assert.match(page, /Lưu trữ công việc là đưa Task khỏi bảng chính/);
  assert.match(page, /isOwner && canEditTasks && !showingArchived && \(/);
});

test("Project reactivation is managed in settings, not duplicated in the board heading", () => {
  assert.match(page, /Chuyển về Đang thực hiện/);
  assert.doesNotMatch(page, /projectReopenButton/);
  assert.match(page, /↶ Mở lại Project/);
  const settingsStart = page.indexOf('<details className={styles.projectSettings}>');
  const boardStart = page.indexOf('<div className={styles.boardHeading}>');
  assert.ok(settingsStart >= 0 && boardStart > settingsStart, "Project lifecycle control belongs in Project settings, before the board");
  assert.match(page.slice(settingsStart, boardStart), /↶ Mở lại Project/);
  assert.doesNotMatch(page.slice(boardStart), /↶ Mở lại Project/);
  assert.match(page, /Khôi phục Project/);
  assert.match(page, /Các thao tác lưu trữ hoặc khôi phục Task đang bị khóa/);
  assert.match(page, /Chỉ Owner của Workspace có thể mở lại Project; công việc hiện ở chế độ chỉ xem/);
});

test("Archived tasks render as a list with lifecycle metadata, not Kanban columns", () => {
  assert.match(page, /className=\{styles\.archivedList\}/);
  assert.match(page, /taskStatusLabel\(task\.status\)/);
  assert.match(page, /Người phụ trách/);
  assert.match(page, /Hạn hoàn thành/);
  assert.match(page, /Hoàn tất/);
  assert.match(page, /Ngày lưu trữ/);
  assert.match(page, /Kho lưu trữ đang trống/);
  assert.match(page, /className=\{styles\.board\} aria-label="Bảng Kanban công việc"/);
});

test("Only an Owner with an active Workspace and Project sees Task restore controls", () => {
  assert.match(page, /const canEditTasks = !taskResult\.error && canWrite && project\.status === "active"/);
  assert.match(page, /isOwner && canEditTasks && task\.archived_at/);
  assert.match(page, /action=\{restoreWorkspaceTaskAction\}/);
  assert.match(page, /Member và Viewer có thể xem thông tin công việc; chỉ Owner được khôi phục công việc/);
});

test("Archive view hides board filters, progress summary, task creation and project editing", () => {
  assert.match(page, /!showingArchived && !taskResult\.error/);
  assert.match(page, /!showingArchived && canEditProject/);
  assert.match(page, /!showingArchived && canRestoreProject/);
  assert.match(page, /!showingArchived && canEditTasks/);
  assert.match(page, /!showingArchived && <nav className=\{styles\.viewFilters\}/);
});

test("Archive-list styling is present and responsive", () => {
  for (const selector of [".archivedList", ".archivedTaskCard", ".archivedTaskMeta", ".archivedRestoreForm", ".archiveEmpty"]) {
    assert.ok(css.includes(selector), `Missing CSS selector ${selector}`);
  }
});
