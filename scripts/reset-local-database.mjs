import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { resolve } from "node:path";

const confirmed = process.argv.includes("--confirm");
if (!confirmed) {
  console.error("TỪ CHỐI: Đây là thao tác xóa và tạo lại toàn bộ database LOCAL.");
  console.error("Chạy lại với: npm run db:reset:local");
  process.exit(2);
}

const projectRoot = process.cwd();
if (!existsSync(resolve(projectRoot, "supabase/config.toml"))) {
  console.error("Không tìm thấy supabase/config.toml. Hãy chạy lệnh tại thư mục dự án.");
  process.exit(2);
}
if (process.env.SUPABASE_DB_URL?.trim()) {
  console.error("TỪ CHỐI: SUPABASE_DB_URL đang được đặt. Gỡ biến này để tránh nhầm kết nối database từ xa.");
  process.exit(2);
}
if (process.env.NODE_ENV === "production") {
  console.error("TỪ CHỐI: Không chạy reset database trong NODE_ENV=production.");
  process.exit(2);
}

console.warn("CẢNH BÁO: Supabase CLI sẽ reset database Supabase LOCAL, chạy lại migrations và seed.sql.");
console.warn("Lệnh này không được thiết kế để reset Supabase Hosted/Remote.");
const command = process.platform === "win32" ? "npx.cmd" : "npx";
const result = spawnSync(command, ["supabase", "db", "reset"], {
  cwd: projectRoot,
  stdio: "inherit",
  shell: process.platform === "win32",
  env: process.env,
});
if (result.error) {
  console.error(result.error.message);
  process.exit(1);
}
process.exit(result.status ?? 1);
