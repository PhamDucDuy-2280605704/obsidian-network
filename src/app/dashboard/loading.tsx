import { PrivateTopbarSkeleton } from "@/components/private/private-topbar";
import styles from "@/components/dashboard/dashboard.module.css";

export default function DashboardLoading() {
  return (
    <>
      <PrivateTopbarSkeleton current="dashboard" />
      <main tabIndex={-1} id="main-content" className={styles.page}>
        <div className={styles.loading} role="status" aria-live="polite">
          <span className={styles.loadingMark} aria-hidden="true" />
          <p>Đang tải không gian cá nhân...</p>
        </div>
      </main>
    </>
  );
}
