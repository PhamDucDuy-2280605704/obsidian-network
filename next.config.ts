import type { NextConfig } from "next";

import { resolveCspReportingEndpoint } from "./src/lib/security/csp-report.mjs";

const cspReportingEndpoint = resolveCspReportingEndpoint({
  vercelEnv: process.env.VERCEL_ENV,
  vercelProjectProductionUrl: process.env.VERCEL_PROJECT_PRODUCTION_URL,
  workspaceAppUrl: process.env.WORKSPACE_APP_URL,
});

const cspReportOnly = [
  "default-src 'self'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
  "object-src 'none'",
  "script-src 'self' 'unsafe-inline'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https:",
  "font-src 'self' data:",
  "connect-src 'self' https://bgmyndhwlkglqrvfunsx.supabase.co wss://bgmyndhwlkglqrvfunsx.supabase.co",
  "manifest-src 'self'",
  "worker-src 'self' blob:",
  ...(cspReportingEndpoint ? ["report-to csp"] : []),
  "report-uri /api/security/csp-report",
  "media-src 'self' blob:"
].join("; ");

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  // Không lộ công nghệ máy chủ qua header X-Powered-By.
  poweredByHeader: false,
  async headers() {
    return [
      // Header bảo mật nền cho mọi trang. Quy tắc riêng bên dưới (trang lời mời) đặt sau nên được ưu tiên.
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=()" },
          ...(cspReportingEndpoint ? [{ key: "Reporting-Endpoints", value: `csp="${cspReportingEndpoint}"` }] : []),
          { key: "Content-Security-Policy-Report-Only", value: cspReportOnly },
        ],
      },
      {
        source: "/workspace-invitations/accept",
        headers: [
          { key: "Referrer-Policy", value: "no-referrer" },
          { key: "Cache-Control", value: "private, no-store, max-age=0" },
          { key: "X-Robots-Tag", value: "noindex, nofollow, noarchive" },
        ],
      },
      {
        source: "/confirm-deletion",
        headers: [
          { key: "Referrer-Policy", value: "no-referrer" },
          { key: "Cache-Control", value: "private, no-store, max-age=0" },
          { key: "X-Robots-Tag", value: "noindex, nofollow, noarchive" },
        ],
      },
    ];
  },
};

export default nextConfig;
