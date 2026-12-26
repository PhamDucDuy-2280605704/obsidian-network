export function AdminLoading({ label = "Đang tải khu quản trị..." }: { label?: string }) {
  return (
    <div className="admin-loading" role="status" aria-live="polite">
      <aside><span>◇</span><i/><i/><i/><i/><i/></aside>
      <main tabIndex={-1} id="main-content"><header><b>OBSIDIAN ADMIN</b><span>ADMIN SESSION</span></header><section><small>ADMIN PORTAL</small><h1>{label}</h1><div/><div/><div/></section></main>
    </div>
  );
}
