import type { Metadata } from "next";
import { InfoPage } from "@/components/site/info-page";

export const metadata: Metadata = {
  title: "Tạo tài khoản",
  robots: { index: false, follow: false },
};

export default function RegisterPage() {
  return (
    <InfoPage
      eyebrow="TÀI KHOẢN / ĐĂNG KÝ"
      title="Đăng ký sẽ được mở sau khi hoàn tất xác thực."
      description="Luồng tạo tài khoản sẽ bao gồm xác minh email, trạng thái tài khoản và các bước bảo vệ phiên đăng nhập."
      note="Hiện chưa có form đăng ký hoạt động. Không nhập hoặc gửi thông tin cá nhân trên trang này."
    />
  );
}
