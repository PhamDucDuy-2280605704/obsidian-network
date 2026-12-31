// Điểm chạy duy nhất cho toàn bộ kiểm thử Node.js của OBSIDIAN NETWORK.
// npm test gọi file này; toàn bộ mô-đun kiểm thử chuyên biệt được nạp ở đây.
import assert from "node:assert/strict";
import test from "node:test";
import { readdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

import "./bao-ve-cong-quan-tri.test.mjs";
import "./bao-ve-nhat-ky-quan-tri.test.mjs";
import "./bo-kiem-thu-e2e-phan-quyen.test.mjs";
import "./chi-muc-khoa-ngoai.test.mjs";
import "./cong-cu-nghiem-thu-phat-hanh.test.mjs";
import "./cookie-phien-xac-thuc.test.mjs";
import "./dang-nhap-quan-tri-va-trinh-duyet.test.mjs";
import "./dieu-khien-tai-khoan-rieng.test.mjs";
import "./duong-dan-quay-lai.test.mjs";
import "./email-moi-workspace.test.mjs";
import "./final-closeout-ops.test.mjs";
import "./giao-dien-design-system.test.mjs";
import "./giao-dien-quyen-owner.test.mjs";
import "./goi-y-email.test.mjs";
import "./he-thong-kieu-chu.test.mjs";
import "./hieu-nang-khu-vuc-rieng.test.mjs";
import "./hoan-tat-xoa-tai-khoan.test.mjs";
import "./hoan-thien-giao-dien-rieng.test.mjs";
import "./hoi-quy-phan-quyen-rbac.test.mjs";
import "./kha-nang-mo-rong-quan-tri.test.mjs";
import "./kiem-soat-chat-luong-giao-dien.test.mjs";
import "./lien-ket-dieu-huong.test.mjs";
import "./loi-moi-workspace-postgres-local.test.mjs";
import "./moi-truong-localhost.test.mjs";
import "./nghiem-thu-bao-mat-workspace.test.mjs";
import "./on-dinh-ci.test.mjs";
import "./phan-hoi-dang-ky.test.mjs";
import "./quan-tri-nen-tang-postgres-local.test.mjs";
import "./quan-tri-nen-tang.test.mjs";
import "./quy-trinh-xoa-tai-khoan.test.mjs";
import "./quyen-truy-cap-security-definer.test.mjs";
import "./san-sang-phat-hanh.test.mjs";
import "./tach-cong-nguoi-dung-quan-tri.test.mjs";
import "./tai-lieu-trien-khai.test.mjs";
import "./thanh-dieu-huong-rieng.test.mjs";
import "./thong-bao-loi-khu-vuc-rieng.test.mjs";
import "./thong-bao-nguoi-dung.test.mjs";
import "./thong-bao-quan-tri-postgres-local.test.mjs";
import "./thong-bao-quan-tri.test.mjs";
import "./thu-thap-bao-cao-csp.test.mjs";
import "./tiep-can-va-csp.test.mjs";
import "./tieu-de-bao-mat.test.mjs";
import "./application-url-policy.test.mjs";
import "./tong-quan.test.mjs";
import "./trang-chu-cong-khai.test.mjs";
import "./tuong-thich-workspace-di-dong.test.mjs";
import "./xac-nhan-email.test.mjs";
import "./xac-nhan-workspace-quan-tri.test.mjs";
import "./xac-thuc-co-ban.test.mjs";

import "./bao-cao-rpc-security-audit.test.mjs";
import "./rpc-callsite-audit.test.mjs";
import "./security-entrypoint-audit.test.mjs";
import "./supabase-key-environment.test.mjs";
import "./workspace-projects-tasks-role-boundaries.test.mjs";
import "./workspace-projects-tasks.test.mjs";
const importedSuiteFiles = [
  "bao-ve-cong-quan-tri.test.mjs",
  "bao-ve-nhat-ky-quan-tri.test.mjs",
  "bo-kiem-thu-e2e-phan-quyen.test.mjs",
  "chi-muc-khoa-ngoai.test.mjs",
  "cong-cu-nghiem-thu-phat-hanh.test.mjs",
  "cookie-phien-xac-thuc.test.mjs",
  "dang-nhap-quan-tri-va-trinh-duyet.test.mjs",
  "dieu-khien-tai-khoan-rieng.test.mjs",
  "duong-dan-quay-lai.test.mjs",
  "email-moi-workspace.test.mjs",
  "final-closeout-ops.test.mjs",
  "giao-dien-design-system.test.mjs",
  "giao-dien-quyen-owner.test.mjs",
  "goi-y-email.test.mjs",
  "he-thong-kieu-chu.test.mjs",
  "hieu-nang-khu-vuc-rieng.test.mjs",
  "hoan-tat-xoa-tai-khoan.test.mjs",
  "hoan-thien-giao-dien-rieng.test.mjs",
  "hoi-quy-phan-quyen-rbac.test.mjs",
  "kha-nang-mo-rong-quan-tri.test.mjs",
  "kiem-soat-chat-luong-giao-dien.test.mjs",
  "lien-ket-dieu-huong.test.mjs",
  "loi-moi-workspace-postgres-local.test.mjs",
  "moi-truong-localhost.test.mjs",
  "nghiem-thu-bao-mat-workspace.test.mjs",
  "on-dinh-ci.test.mjs",
  "phan-hoi-dang-ky.test.mjs",
  "quan-tri-nen-tang-postgres-local.test.mjs",
  "quan-tri-nen-tang.test.mjs",
  "quy-trinh-xoa-tai-khoan.test.mjs",
  "quyen-truy-cap-security-definer.test.mjs",
  "san-sang-phat-hanh.test.mjs",
  "tach-cong-nguoi-dung-quan-tri.test.mjs",
  "tai-lieu-trien-khai.test.mjs",
  "thanh-dieu-huong-rieng.test.mjs",
  "thong-bao-loi-khu-vuc-rieng.test.mjs",
  "thong-bao-nguoi-dung.test.mjs",
  "thong-bao-quan-tri-postgres-local.test.mjs",
  "thong-bao-quan-tri.test.mjs",
  "thu-thap-bao-cao-csp.test.mjs",
  "tiep-can-va-csp.test.mjs",
  "tieu-de-bao-mat.test.mjs",
  "application-url-policy.test.mjs",
  "tong-quan.test.mjs",
  "trang-chu-cong-khai.test.mjs",
  "tuong-thich-workspace-di-dong.test.mjs",
  "xac-nhan-email.test.mjs",
  "xac-nhan-workspace-quan-tri.test.mjs",
  "xac-thuc-co-ban.test.mjs",
  "bao-cao-rpc-security-audit.test.mjs",
  "rpc-callsite-audit.test.mjs",
  "security-entrypoint-audit.test.mjs",
  "supabase-key-environment.test.mjs",
  "workspace-projects-tasks-role-boundaries.test.mjs",
  "workspace-projects-tasks.test.mjs",
];

test("Điểm chạy tổng hợp nạp đầy đủ và đúng một lần mọi mô-đun kiểm thử", async () => {
  const directory = path.dirname(fileURLToPath(import.meta.url));
  const actualSuiteFiles = (await readdir(directory))
    .filter((name) => name.endsWith(".test.mjs") && name !== "chay-toan-bo.test.mjs")
    .sort();
  assert.deepEqual([...importedSuiteFiles].sort(), actualSuiteFiles);
  assert.equal(importedSuiteFiles.length, actualSuiteFiles.length);
});
