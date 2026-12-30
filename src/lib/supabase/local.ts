import { getSupabasePublicConfig } from "./env";

// Trả về true khi app đang trỏ tới Supabase chạy local (loopback), nơi email được hiển thị trong Mailpit.
// Với project Supabase trên mạng, email được gửi thẳng tới hộp thư của người dùng nên không nhắc Mailpit.
export function isLocalSupabase(): boolean {
  const config = getSupabasePublicConfig();
  if (!config) return false;
  try {
    const hostname = new URL(config.url).hostname.toLowerCase();
    const ipv4Loopback = ["127", "0", "0", "1"].join(".");
    return ["localhost", "::1", "[::1]", ipv4Loopback].includes(hostname);
  } catch {
    return false;
  }
}

// Chọn nội dung theo môi trường: gợi ý kỹ thuật (migration, RLS, Supabase Local...) chỉ hiển thị khi chạy local,
// còn trên project thật người dùng chỉ thấy thông báo thân thiện.
export function devHint(localText: string, userText: string): string {
  return isLocalSupabase() ? localText : userText;
}
