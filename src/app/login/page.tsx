import type { Metadata } from "next";
import { InfoPage } from "@/components/site/info-page";

export const metadata: Metadata = {
  title: "Đăng nhập",
  robots: { index: false, follow: false },
};

export default function LoginPage() {
  return (
    <InfoPage
      eyebrow="TÀI KHOẢN / ĐĂNG NHẬP"
      title="Luồng đăng nhập đang được chuẩn bị."
      description="Màn hình xác thực sẽ được hoàn thiện cùng Module Tài khoản và Xác thực, bao gồm quản lý phiên và các trạng thái bảo mật cần thiết."
      note="Hiện chưa có form đăng nhập hoạt động. Không nhập hoặc gửi thông tin tài khoản trên trang này."
    />
  );
}
