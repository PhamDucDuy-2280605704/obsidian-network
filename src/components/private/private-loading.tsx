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
      <main tabIndex={-1} id="main-content" className="account-page">
        <div className="container account-card" role="status" aria-live="polite">
          <p>{label}</p>
          {/* Khung xương giữ chỗ để trang không giật khi dữ liệu về */}
          <div className="skeleton" aria-hidden="true">
            <span /><span /><span /><span />
          </div>
        </div>
      </main>
    </>
  );
}
