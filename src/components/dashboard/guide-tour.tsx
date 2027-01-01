"use client";

import { useEffect, useRef, useState } from "react";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import styles from "./start.module.css";

const STEPS = [
  { target: "next", title: "Việc nên làm ngay", text: "Không biết bắt đầu từ đâu thì bấm nút trong khung này. Hệ thống đã chọn sẵn việc quan trọng nhất." },
  { target: "tasks", title: "Việc của tôi", text: "Các việc được giao cho bạn, việc gần hạn đứng trước. Bấm vào để mở và cập nhật trạng thái." },
  { target: "groups", title: "Nhóm của tôi", text: "Mỗi nhóm (Workspace) có dự án và thành viên riêng. Bấm tên nhóm để vào." },
  { target: "how", title: "Ba bước sử dụng", text: "Tạo nhóm, mời người và lập dự án, rồi giao việc. Làm theo thứ tự này." },
  { target: "inbox", title: "Thông báo", text: "Lời mời, thay đổi thành viên và tin từ hệ thống nằm ở đây." },
  { target: "account", title: "Tài khoản", text: "Bấm để mở: xem hồ sơ, email và quyền riêng tư." },
  { target: "nav", title: "Thanh menu", text: "Từ trang nào cũng quay lại được Việc của tôi hoặc Nhóm làm việc." },
  { target: "replay", title: "Xem lại bất cứ lúc nào", text: "Quên cách dùng thì bấm nút này." },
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

  // Đánh dấu đã xem ngay khi tự hiện, để tải lại trang không hiện lần nữa.
  useEffect(() => {
    // Lưu vào metadata của tài khoản nên đổi máy cũng không hiện lại.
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
  // Khung chú thích đặt ở nửa màn hình không che vùng đang được chỉ.
  const atTop = box !== null && typeof window !== "undefined" && box.top + box.height / 2 > window.innerHeight / 2;

  return (
    <>
      <button type="button" className={styles.replay} data-tour="replay" onClick={() => setStep(0)}>Xem lại hướng dẫn</button>
      <dialog ref={dialog} className={styles.tour} onClose={() => setStep(null)} aria-labelledby="tour-title">
        {box && <div className={styles.spot} style={{ top: box.top - 8, left: box.left - 8, width: box.width + 16, height: box.height + 16 }} aria-hidden="true" />}
        <div className={`${styles.tip} ${atTop ? styles.tipTop : ""}`} aria-live="polite">
          <small>Bước {(step ?? 0) + 1} trên {STEPS.length}</small>
          <h2 id="tour-title">{current.title}</h2>
          <p>{current.text}</p>
          <div>
            <button type="button" onClick={() => setStep(null)}>Bỏ qua</button>
            <button type="button" disabled={!step} onClick={() => setStep((s) => (s ? s - 1 : 0))}>Quay lại</button>
            <button type="button" className={styles.primary} onClick={() => setStep((s) => (s === null || s >= STEPS.length - 1 ? null : s + 1))}>
              {step === STEPS.length - 1 ? "Xong" : "Tiếp"}
            </button>
          </div>
        </div>
      </dialog>
    </>
  );
}
