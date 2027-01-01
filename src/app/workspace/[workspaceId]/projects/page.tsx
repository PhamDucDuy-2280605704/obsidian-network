import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Projects & Tasks",
  robots: { index: false, follow: false },
};

export { default } from "@/app/workspaces/[workspaceId]/projects/page";
