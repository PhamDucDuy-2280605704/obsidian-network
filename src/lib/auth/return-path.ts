import { safeInternalPath } from "./redirects";

// Đường dẫn mặc định sau khi đăng nhập/đăng ký khi không có return path hợp lệ.
export const DEFAULT_RETURN_PATH = "/overview";

// Tạo liên kết giữa các trang xác thực (login <-> register) mà vẫn giữ return path.
// `returnTo` luôn được kiểm tra lại bằng safeInternalPath; giá trị mặc định thì không cần gắn `next`.
export function authLink(path: "/login" | "/register", returnTo: string): string {
  const safe = safeInternalPath(returnTo, DEFAULT_RETURN_PATH);
  return safe === DEFAULT_RETURN_PATH ? path : `${path}?next=${encodeURIComponent(safe)}`;
}
