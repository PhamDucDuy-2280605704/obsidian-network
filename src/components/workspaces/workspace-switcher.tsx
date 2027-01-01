"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";
import { Icon } from "@/components/ui/icon";
import styles from "./workspace-switcher.module.css";

export type WorkspaceSwitcherItem = {
  id: string;
  name: string;
  slug: string;
  status: "active" | "archived";
  role: "owner" | "member" | "viewer";
};

export function WorkspaceSwitcher({
  workspaces,
  currentWorkspaceId = null,
}: {
  workspaces: WorkspaceSwitcherItem[];
  currentWorkspaceId?: string | null;
}) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const menuId = useId();
  const current = workspaces.find((workspace) => workspace.id === currentWorkspaceId) ?? null;

  useEffect(() => {
    if (!open) return;
    const handlePointerDown = (event: PointerEvent) => {
      if (event.target instanceof Node && !rootRef.current?.contains(event.target)) setOpen(false);
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  const title = current?.name ?? "Tất cả Workspace";
  const subtitle = current
    ? `${current.role.toUpperCase()} · ${current.status === "active" ? "Đang hoạt động" : "Đã lưu trữ"}`
    : `${workspaces.length} Workspace bạn tham gia`;

  return (
    <div className={styles.root} ref={rootRef}>
      <button
        className={styles.trigger}
        type="button"
        aria-expanded={open}
        aria-controls={menuId}
        onClick={() => setOpen((value) => !value)}
      >
        <span className={styles.mark} aria-hidden="true"><Icon name="workspace" size={18} /></span>
        <span className={styles.currentCopy}>
          <span className={styles.eyebrow}>WORKSPACE HIỆN TẠI</span>
          <strong>{title}</strong>
          <small>{subtitle}</small>
        </span>
        <span className={`${styles.chevron} ${open ? styles.chevronOpen : ""}`} aria-hidden="true"><Icon name="chevron-down" size={15} /></span>
      </button>
      {open && (
        <nav className={styles.menu} id={menuId} aria-label="Chuyển Workspace">
          <Link
            href="/workspace"
            className={`${styles.menuItem} ${!current ? styles.menuItemCurrent : ""}`}
            aria-current={!current ? "page" : undefined}
            onClick={() => setOpen(false)}
          >
            <span className={styles.menuGlyph} aria-hidden="true"><Icon name="grid" size={17} /></span>
            <span><strong>Tất cả Workspace</strong><small>Danh sách và trạng thái</small></span>
          </Link>
          {workspaces.map((workspace) => {
            const selected = workspace.id === currentWorkspaceId;
            return (
              <Link
                key={workspace.id}
                href={`/workspace/${workspace.id}`}
                className={`${styles.menuItem} ${selected ? styles.menuItemCurrent : ""}`}
                aria-current={selected ? "page" : undefined}
                onClick={() => setOpen(false)}
              >
                <span className={styles.menuGlyph} aria-hidden="true"><Icon name="workspace" size={17} /></span>
                <span>
                  <strong>{workspace.name}</strong>
                  <small>/{workspace.slug} · {workspace.role.toUpperCase()} · {workspace.status === "active" ? "Đang hoạt động" : "Đã lưu trữ"}</small>
                </span>
                {selected && <span className={styles.selectedMark} aria-label="Đang chọn"><Icon name="check" size={15} /></span>}
              </Link>
            );
          })}
          {workspaces.length === 0 && <p className={styles.empty}>Bạn chưa tham gia Workspace nào.</p>}
          <Link href="/workspace#tao-workspace" className={styles.createLink} onClick={() => setOpen(false)}>＋ Tạo Workspace mới</Link>
        </nav>
      )}
    </div>
  );
}
