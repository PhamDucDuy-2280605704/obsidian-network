import { PrivateTopbarSkeleton, type PrivateSection } from "./private-topbar";

type PrivateLoadingProps = {
  current?: PrivateSection;
  label: string;
};

// Màn hình chờ cho các trang private: giữ thanh điều hướng để việc chuyển trang liền mạch.
export function PrivateLoading({ current, label }: PrivateLoadingProps) {
  return (
    <>
      <PrivateTopbarSkeleton current={current} />
      <main className="account-page">
        <div className="container account-card" role="status" aria-live="polite">
          {label}
        </div>
      </main>
    </>
  );
}
