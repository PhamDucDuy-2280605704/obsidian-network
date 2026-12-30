export function SupabaseSetupNotice() {
  return (
    <div className="auth-notice" role="status">
      <strong>Chưa cấu hình Supabase.</strong>
      <span>
        Tạo hoặc cập nhật file <code>.env.local</code> bằng URL project và publishable key
        của Supabase Hosted hoặc Supabase Local, sau đó khởi động lại Next.js.
        Không dùng secret/service_role key ở trình duyệt.
      </span>
    </div>
  );
}
