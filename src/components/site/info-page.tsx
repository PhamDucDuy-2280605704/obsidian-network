import Link from "next/link";
import { SiteHeader } from "@/components/site/site-header";
import { SiteFooter } from "@/components/site/site-footer";

type InfoPageProps = {
  eyebrow: string;
  title: string;
  description: string;
  note: string;
};

export function InfoPage({ eyebrow, title, description, note }: InfoPageProps) {
  return (
    <>
      <SiteHeader />
      <main tabIndex={-1} id="main-content" className="info-page">
        <div className="container info-page-inner">
          <span className="eyebrow">{eyebrow}</span>
          <h1>{title}</h1>
          <p className="info-lead">{description}</p>
          <div className="info-note">
            <span className="info-note-mark" aria-hidden="true">i</span>
            <p>{note}</p>
          </div>
          <Link className="text-link" href="/">← Quay về trang chủ</Link>
        </div>
      </main>
      <SiteFooter />
    </>
  );
}
