import Link from "next/link";
import { BrandMark } from "@/components/brand/brand-mark";

const navigation = [
  { href: "/#overview", label: "Tổng quan" },
  { href: "/#workspaces", label: "Workspace" },
  { href: "/#principles", label: "Nguyên tắc" },
  { href: "/#workflow", label: "Cách vận hành" },
];

export function SiteHeader({ authenticated = false }: { authenticated?: boolean }) {
  return (
    <header className="site-header">
      <div className="container header-inner">
        <Link className="brand-link" href="/" aria-label="OBSIDIAN NETWORK — Trang chủ">
          <BrandMark />
        </Link>

        <nav className="desktop-nav" aria-label="Điều hướng chính">
          {navigation.map((item) => (
            <Link href={item.href} key={item.href}>
              {item.label}
            </Link>
          ))}
        </nav>

        <div className="header-actions">
          {authenticated ? (
            <Link className="button button--small button--light" href="/workspaces">
              Vào Workspace <span aria-hidden="true">↗</span>
            </Link>
          ) : (
            <>
              <Link className="header-login" href="/login">
                Đăng nhập
              </Link>
              <Link className="button button--small button--light" href="/register">
                Tạo tài khoản <span aria-hidden="true">↗</span>
              </Link>
            </>
          )}
        </div>

        <details className="mobile-menu">
          <summary aria-label="Mở menu điều hướng">
            <span />
            <span />
          </summary>
          <nav className="mobile-nav" aria-label="Điều hướng di động">
            {navigation.map((item) => (
              <Link href={item.href} key={item.href}>
                {item.label}
              </Link>
            ))}
            {authenticated ? (
              <Link href="/workspaces">Vào Workspace</Link>
            ) : (
              <>
                <Link href="/login">Đăng nhập</Link>
                <Link href="/register">Tạo tài khoản</Link>
              </>
            )}
          </nav>
        </details>
      </div>
    </header>
  );
}
