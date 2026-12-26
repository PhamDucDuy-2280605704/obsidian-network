import type { Metadata } from "next";
import { SiteHeader } from "@/components/site/site-header";
import { SiteFooter } from "@/components/site/site-footer";

export const metadata: Metadata = {
  title: "Điều khoản sử dụng",
  description: "Thông tin dự thảo về điều khoản sử dụng OBSIDIAN NETWORK.",
};

export default function TermsOfUsePage() {
  return (
    <>
      <SiteHeader />
      <main tabIndex={-1} id="main-content" className="document-page">
        <div className="container document-inner">
          <span className="eyebrow eyebrow--dark">THÔNG TIN / ĐIỀU KHOẢN</span>
          <h1>Điều khoản sử dụng</h1>
          <p className="document-status">BẢN DỰ THẢO — CHƯA PHẢI ĐIỀU KHOẢN CUỐI CÙNG</p>
          <p className="document-lead">
            Trang này sẽ mô tả quy tắc sử dụng OBSIDIAN NETWORK khi các chức năng tài khoản và
            workspace được đưa vào hoạt động.
          </p>
          <section>
            <h2>1. Phạm vi dịch vụ</h2>
            <p>Sản phẩm được định hướng cung cấp quản lý workspace, thành viên, phân quyền theo vai trò, thông báo trong ứng dụng và công cụ quản trị nền tảng.</p>
          </section>
          <section>
            <h2>2. Tài khoản và trách nhiệm</h2>
            <p>Các yêu cầu về xác minh email, bảo vệ thông tin đăng nhập, trạng thái tài khoản và trách nhiệm của người dùng sẽ được công bố trước khi chức năng đăng ký được kích hoạt.</p>
          </section>
          <section>
            <h2>3. Quyền truy cập workspace</h2>
            <p>Workspace chỉ có ba vai trò: Owner, Member và Viewer. Owner quản trị thành viên và cài đặt trong Workspace của mình. Platform Admin là quyền cấp nền tảng riêng, được đọc nội dung riêng tư của mọi Workspace kể cả khi không có membership; quyền đọc này không mặc định cho phép sửa, xóa hoặc thực hiện thao tác thay người dùng.</p>
          </section>
          <section>
            <h2>4. Thay đổi điều khoản</h2>
            <p>Bản điều khoản chính thức sẽ nêu cách thông báo các thay đổi, ngày có hiệu lực và phương thức liên hệ sau khi chủ dự án phê duyệt nội dung pháp lý.</p>
          </section>
          <p className="document-disclaimer">Tài liệu này là bản dự thảo phục vụ quá trình xây dựng sản phẩm, không thay thế tư vấn pháp lý và chưa được sử dụng làm điều khoản ràng buộc.</p>
        </div>
      </main>
      <SiteFooter />
    </>
  );
}
