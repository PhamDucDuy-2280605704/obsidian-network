"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import styles from "./workspace-list.module.css";

export type WorkspaceListItem = {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  status: "active" | "archived";
  created_at: string;
  role: "owner" | "member" | "viewer";
};

type Tab = "all" | "active" | "archived";

export function WorkspaceList({ workspaces }: { workspaces: WorkspaceListItem[] }) {
  const [tab, setTab] = useState<Tab>("all");
  const [search, setSearch] = useState("");
  const counts = useMemo(() => ({
    all: workspaces.length,
    active: workspaces.filter((workspace) => workspace.status === "active").length,
    archived: workspaces.filter((workspace) => workspace.status === "archived").length,
  }), [workspaces]);
  const visible = useMemo(() => {
    const query = search.trim().toLocaleLowerCase("vi");
    return workspaces.filter((workspace) => {
      const inStatus = tab === "all" || workspace.status === tab;
      const matches = !query || `${workspace.name} ${workspace.slug} ${workspace.description ?? ""}`.toLocaleLowerCase("vi").includes(query);
      return inStatus && matches;
    });
  }, [search, tab, workspaces]);

  return (
    <section className={styles.section} aria-labelledby="workspace-list-heading">
      <div className={styles.sectionHeader}>
        <div>
          <p className={styles.eyebrow}>KHÔNG GIAN CỦA BẠN</p>
          <h2 id="workspace-list-heading">Danh sách Workspace</h2>
        </div>
        <span className={styles.total}>{visible.length} / {counts[tab]}</span>
      </div>

      <div className={styles.tabs} role="group" aria-label="Lọc trạng thái Workspace">
        <button type="button" aria-pressed={tab === "all"} className={tab === "all" ? styles.tabActive : styles.tab} onClick={() => setTab("all")}>
          Tổng Workspace <strong>{counts.all}</strong>
        </button>
        <button type="button" aria-pressed={tab === "active"} className={tab === "active" ? styles.tabActive : styles.tab} onClick={() => setTab("active")}>
          Đang hoạt động <strong>{counts.active}</strong>
        </button>
        <button type="button" aria-pressed={tab === "archived"} className={tab === "archived" ? styles.tabActive : styles.tab} onClick={() => setTab("archived")}>
          Đã lưu trữ <strong>{counts.archived}</strong>
        </button>
      </div>

      <label className={styles.search}>
        <span>Tìm Workspace</span>
        <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Tên, slug hoặc mô tả..." />
      </label>

      {visible.length ? (
        <div className={styles.grid}>
          {visible.map((workspace) => (
            <article className={styles.card} key={workspace.id}>
              <div className={styles.cardTop}>
                <span className={workspace.status === "active" ? styles.statusActive : styles.statusArchived}>
                  {workspace.status === "active" ? "ĐANG HOẠT ĐỘNG" : "ĐÃ LƯU TRỮ"}
                </span>
                <span className={styles.role}>{workspace.role === "owner" ? "OWNER" : workspace.role === "member" ? "MEMBER" : "VIEWER"}</span>
              </div>
              <h3>{workspace.name}</h3>
              <p className={styles.slug}>/{workspace.slug}</p>
              <p className={styles.description}>{workspace.description || "Chưa có mô tả cho Workspace này."}</p>
              <Link href={`/workspace/${workspace.id}`} className={styles.openLink}>
                {workspace.status === "archived" ? (workspace.role === "owner" ? "Xem và khôi phục" : "Xem Workspace đã lưu trữ") : "Mở Workspace"} <span aria-hidden="true">↗</span>
              </Link>
            </article>
          ))}
        </div>
      ) : (
        <div className={styles.empty} role="status">
          <strong>{search ? "Không tìm thấy Workspace phù hợp." : tab === "archived" ? "Chưa có Workspace lưu trữ." : tab === "active" ? "Chưa có Workspace đang hoạt động." : "Bạn chưa tham gia Workspace nào."}</strong>
          <span>{search ? "Thử một từ khóa khác hoặc đổi trạng thái lọc." : "Tạo Workspace đầu tiên hoặc chấp nhận lời mời để bắt đầu."}</span>
        </div>
      )}
    </section>
  );
}
