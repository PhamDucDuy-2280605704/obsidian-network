import Link from "next/link";
import { BrandMark } from "@/components/brand/brand-mark";

export function SiteFooter() {
  return (
    <footer className="site-footer">
      <div className="container footer-main">
        <div className="footer-brand-block">
          <Link className="brand-link" href="/" aria-label="OBSIDIAN NETWORK — Trang chủ">
            <BrandMark />
          </Link>
          <p>
            Một nền tảng được xây dựng để quản lý workspace, thành viên và quyền truy cập
            trong cùng một hệ thống rõ ràng.
          </p>
        </div>

        <div className="footer-links-group">
          <span className="footer-label">KHÁM PHÁ</span>
          <Link href="/#workspaces">Workspace</Link>
          <Link href="/#principles">Nguyên tắc</Link>
          <Link href="/#workflow">Cách vận hành</Link>
        </div>

        <div className="footer-links-group">
          <span className="footer-label">TÀI KHOẢN</span>
          <Link href="/login">Đăng nhập</Link>
          <Link href="/register">Tạo tài khoản</Link>
        </div>

        <div className="footer-links-group">
          <span className="footer-label">THÔNG TIN</span>
          <Link href="/privacy-policy">Quyền riêng tư</Link>
          <Link href="/terms-of-use">Điều khoản sử dụng</Link>
        </div>
      </div>

      <div className="container footer-bottom">
        <span>© OBSIDIAN NETWORK</span>
        <span className="footer-status"><i aria-hidden="true" /> Đang trong giai đoạn xây dựng</span>
      </div>
    </footer>
  );
}
