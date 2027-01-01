import type { Metadata } from "next";
import type { ReactNode } from "react";
import "./globals.css";
import "./typography.css";
import "./ui-foundation.css";
import "./theme.css";
import "./system.css";

const siteDescription =
  "OBSIDIAN NETWORK — nền tảng quản lý workspace, thành viên và quyền truy cập với cấu trúc rõ ràng.";

export const metadata: Metadata = {
  title: {
    default: "OBSIDIAN NETWORK — Workspace Management",
    template: "%s | OBSIDIAN NETWORK",
  },
  description: siteDescription,
  applicationName: "OBSIDIAN NETWORK",
  openGraph: {
    type: "website",
    locale: "vi_VN",
    siteName: "OBSIDIAN NETWORK",
    title: "OBSIDIAN NETWORK — Workspace Management",
    description: siteDescription,
  },
  icons: {
    icon: [{ url: "/icon.svg", type: "image/svg+xml" }],
  },
};

export default function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <html lang="vi" data-scroll-behavior="smooth">
      <body>
        <a className="skip-link" href="#main-content">Bỏ qua đến nội dung chính</a>
        {children}
      </body>
    </html>
  );
}
