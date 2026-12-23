import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Hồ sơ cá nhân",
  robots: { index: false, follow: false },
};

export { default } from "@/app/account/profile/page";
