import type { Metadata } from "next";
import { SiteHeader } from "@/components/site/site-header";
import { SiteFooter } from "@/components/site/site-footer";

export const metadata: Metadata = {
  title: "Quyền riêng tư",
  description: "Thông tin dự thảo về quyền riêng tư của OBSIDIAN NETWORK.",
};

export default function PrivacyPolicyPage() {
  return (
    <>
      <SiteHeader />
      <main tabIndex={-1} id="main-content" className="document-page">
        <div className="container document-inner">
          <span className="eyebrow eyebrow--dark">THÔNG TIN / QUYỀN RIÊNG TƯ</span>
          <h1>Quyền riêng tư</h1>
          <p className="document-status">BẢN DỰ THẢO — CHƯA PHẢI CHÍNH SÁCH CUỐI CÙNG</p>
          <p className="document-lead">
            OBSIDIAN NETWORK được định hướng thu thập và xử lý dữ liệu ở mức cần thiết để cung cấp
            các chức năng tài khoản, workspace và quản trị đã công bố.
          </p>
          <section>
            <h2>1. Phạm vi dữ liệu</h2>
            <p>Trong giai đoạn Public Home hiện tại, website không có biểu mẫu thu thập thông tin, không tích hợp analytics bên thứ ba và không chủ động theo dõi hành vi người dùng.</p>
          </section>
          <section>
            <h2>2. Dữ liệu tài khoản và workspace</h2>
            <p>Khi các module tương ứng được triển khai, những dữ liệu cần thiết có thể bao gồm thông tin hồ sơ, thông tin workspace, thành viên, lời mời và thông báo. Mục đích, căn cứ xử lý, thời hạn lưu trữ và quyền của người dùng sẽ được mô tả cụ thể trước khi tính năng được kích hoạt.</p>
          </section>
          <section>
            <h2>3. Bảo vệ dữ liệu</h2>
            <p>Kiến trúc sản phẩm hướng tới kiểm soát quyền ở phía server, cô lập dữ liệu theo workspace và hạn chế quyền truy cập theo vai trò. Các biện pháp này sẽ chỉ được mô tả là đã triển khai sau khi được kiểm thử trong môi trường tương ứng.</p>
          </section>
          <section>
            <h2>4. Liên hệ và cập nhật</h2>
            <p>Thông tin pháp lý và kênh liên hệ chính thức sẽ được bổ sung sau khi chủ dự án cung cấp và phê duyệt. Không có địa chỉ hoặc pháp nhân nào được giả định trong bản dự thảo này.</p>
          </section>
          <p className="document-disclaimer">Tài liệu này là nội dung khởi đầu để rà soát; cần được chủ dự án xem xét và hoàn thiện trước khi website vận hành công khai.</p>
        </div>
      </main>
      <SiteFooter />
    </>
  );
}
