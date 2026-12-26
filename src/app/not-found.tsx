import Link from "next/link";
import { SiteHeader } from "@/components/site/site-header";
import { SiteFooter } from "@/components/site/site-footer";

export default function NotFound() {
  return (
    <>
      <SiteHeader />
      <main tabIndex={-1} id="main-content" className="info-page">
        <div className="container info-page-inner info-page-inner--404">
          <span className="eyebrow">404 / KHÔNG TÌM THẤY</span>
          <div className="error-code">404</div>
          <h1>Trang này không tồn tại.</h1>
          <p className="info-lead">Đường dẫn có thể đã thay đổi hoặc không còn khả dụng.</p>
          <Link className="button button--light" href="/">Về trang chủ <span aria-hidden="true">↗</span></Link>
        </div>
      </main>
      <SiteFooter />
    </>
  );
}
