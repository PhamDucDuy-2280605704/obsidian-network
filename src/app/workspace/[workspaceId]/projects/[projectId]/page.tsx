import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Project · Bảng công việc",
  robots: { index: false, follow: false },
};

export { default } from "@/app/workspaces/[workspaceId]/projects/[projectId]/page";
