import type { ReactNode } from "react";
import { PrivateTopbar, type PrivateSection } from "@/components/private/private-topbar";

type MainLayoutProps = {
  current?: PrivateSection;
  userId: string;
  email: string | null;
  children: ReactNode;
};

/** Shared User Portal frame. Admin Portal deliberately has a different AdminShell. */
export function MainLayout({ current, userId, email, children }: MainLayoutProps) {
  return (
    <>
      <PrivateTopbar current={current} userId={userId} email={email} />
      {children}
    </>
  );
}
