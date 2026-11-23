import styles from "@/components/dashboard/dashboard.module.css";

export default function DashboardLoading() {
  return (
    <main className={styles.page}>
      <div className={styles.loading} role="status" aria-live="polite">
        <span className={styles.loadingMark} aria-hidden="true" />
        <p>Đang tải không gian cá nhân...</p>
      </div>
    </main>
  );
}