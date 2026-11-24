import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: ["/login", "/register", "/forgot-password", "/reset-password", "/verify-email", "/account", "/dashboard", "/workspaces", "/workspace-invitations", "/workspace", "/notifications", "/admin"],
    },
  };
}
