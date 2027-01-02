"use client";

import { useEffect, useRef, useState } from "react";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import styles from "./start.module.css";

const STEPS = [
  { target: "next", title: "Việc ưu tiên", text: "Bắt đầu từ hành động nổi bật này. Hệ thống chọn việc gần hạn hoặc bước tiếp theo phù hợp." },
  { target: "tasks", title: "Việc của tôi", text: "Các công việc được giao cho bạn. Chọn một việc để mở bảng Project và cập nhật tiến độ." },
  { target: "groups", title: "Workspace của tôi", text: "Mỗi Workspace có Project, công việc và thành viên riêng. Chọn một Workspace để vào." },
  { target: "nav", title: "Thanh điều hướng", text: "Dùng menu phía trên để mở Tổng quan, Workspace, Thông báo hoặc hồ sơ cá nhân." },
  { target: "replay", title: "Xem lại hướng dẫn", text: "Bạn có thể mở lại hướng dẫn này bất cứ lúc nào bằng nút bên cạnh lời chào." },
];

export function GuideTour({ autoStart }: { autoStart: boolean }) {
  const [step, setStep] = useState<number | null>(autoStart ? 0 : null);
  const [box, setBox] = useState<DOMRect | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const open = step !== null;

  useEffect(() => {
    const node = dialog.current;
    if (!node) return;
    if (open && !node.open) node.showModal();
    if (!open && node.open) node.close();
  }, [open]);

  useEffect(() => {
    if (autoStart) void createSupabaseBrowserClient()?.auth.updateUser({ data: { guide_seen: true } }).catch(() => {});
  }, [autoStart]);

  useEffect(() => {
    if (step === null) return;
    const target = document.querySelector(`[data-tour="${STEPS[step].target}"]`);
    target?.scrollIntoView({ block: "center" });
    const measure = () => setBox(target?.getBoundingClientRect() ?? null);
    const frame = requestAnimationFrame(measure);
    window.addEventListener("resize", measure);
    window.addEventListener("scroll", measure, true);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("resize", measure);
      window.removeEventListener("scroll", measure, true);
    };
  }, [step]);

  const current = STEPS[step ?? 0];
  const atTop = box !== null && typeof window !== "undefined" && box.top + box.height / 2 > window.innerHeight / 2;

  return (
    <>
      <button type="button" className={styles.replay} data-tour="replay" onClick={() => setStep(0)}>Xem hướng dẫn</button>
      <dialog ref={dialog} className={styles.tour} onClose={() => setStep(null)} aria-labelledby="tour-title">
        {box && <div className={styles.spot} style={{ top: box.top - 8, left: box.left - 8, width: box.width + 16, height: box.height + 16 }} aria-hidden="true" />}
        <div className={`${styles.tip} ${atTop ? styles.tipTop : ""}`} aria-live="polite">
          <small>Bước {(step ?? 0) + 1} / {STEPS.length}</small>
          <h2 id="tour-title">{current.title}</h2>
          <p>{current.text}</p>
          <div>
            <button type="button" onClick={() => setStep(null)}>Bỏ qua</button>
            <button type="button" disabled={!step} onClick={() => setStep((value) => (value ? value - 1 : 0))}>Quay lại</button>
            <button type="button" className={styles.primary} onClick={() => setStep((value) => (value === null || value >= STEPS.length - 1 ? null : value + 1))}>
              {step === STEPS.length - 1 ? "Hoàn tất" : "Tiếp"}
            </button>
          </div>
        </div>
      </dialog>
    </>
  );
}