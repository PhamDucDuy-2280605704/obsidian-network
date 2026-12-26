import type { ReactNode } from "react";
import Link from "next/link";
import { BrandMark } from "@/components/brand/brand-mark";
import styles from "./auth-shell.module.css";

export function AuthShell({
  eyebrow,
  title,
  description,
  children,
}: {
  eyebrow: string;
  title: string;
  description: string;
  children?: ReactNode;
}) {
  return (
    <main tabIndex={-1} id="main-content" className="auth-page">
      <div className="auth-shell">
        <Link className="auth-brand" href="/" aria-label="OBSIDIAN NETWORK — Trang chủ">
          <BrandMark />
        </Link>
        <span className="eyebrow">{eyebrow}</span>
        <h1 className={`auth-title ${styles.title}`}>{title}</h1>
        <p className="auth-description">{description}</p>
        {children}
        <div className="auth-back-link">
          <Link href="/">← Về trang chủ</Link>
        </div>
      </div>
    </main>
  );
}

