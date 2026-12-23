import { PrivateLoading } from "@/components/private/private-loading";

// Ranh giới Suspense riêng cho trang tùy chỉnh thông báo.
// Khi điều hướng từ /notifications sang /notifications/preferences, hai trang dùng chung
// loading.tsx của segment cha nên fallback không được hiển thị lại; cần ranh giới riêng
// để Next.js 16 (Cache Components) coi điều hướng này là tức thì.
export default function NotificationPreferencesLoading() {
  return <PrivateLoading current="notifications" label="Đang tải tùy chỉnh thông báo..." />;
}
