"use client";

import Link from "next/link";

type ErrorPageProps = {
  error: Error & { digest?: string };
  reset: () => void;
};

export default function ErrorPage({ reset }: ErrorPageProps) {
  return (
    <main tabIndex={-1} id="main-content" className="info-page" role="alert">
      <div className="container info-page-inner">
        <span className="eyebrow">LỖI / KHÔNG THỂ TẢI TRANG</span>
        <h1>Đã có sự cố khi hiển thị nội dung.</h1>
        <p className="info-lead">
          Nội dung chưa thể tải như mong đợi. Bạn có thể thử lại hoặc quay về trang chủ.
        </p>
        <div className="error-actions">
          <button className="button button--light" type="button" onClick={reset}>Thử lại</button>
          <Link className="button button--outline" href="/">Về trang chủ</Link>
        </div>
      </div>
    </main>
  );
}
