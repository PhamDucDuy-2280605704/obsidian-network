import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Workspace",
  robots: { index: false, follow: false },
};

export { default } from "@/app/workspaces/[workspaceId]/page";
