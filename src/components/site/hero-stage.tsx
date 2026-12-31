"use client";

import { useRef, type PointerEvent, type ReactNode } from "react";

// Sân khấu 3D của trang chủ: nghiêng theo con trỏ, chỉ đổi biến CSS nên không render lại React.
export function HeroStage({ children, label }: { children: ReactNode; label: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const tilt = (x: number, y: number) => {
    ref.current?.style.setProperty("--tilt-x", `${(-y * 10).toFixed(2)}deg`);
    ref.current?.style.setProperty("--tilt-y", `${(x * 14).toFixed(2)}deg`);
  };
  const onMove = (event: PointerEvent<HTMLDivElement>) => {
    if (event.pointerType !== "mouse") return;
    const box = event.currentTarget.getBoundingClientRect();
    tilt((event.clientX - box.left) / box.width - 0.5, (event.clientY - box.top) / box.height - 0.5);
  };
  return (
    <div ref={ref} className="hero-visual hero-stage" role="img" aria-label={label} onPointerMove={onMove} onPointerLeave={() => tilt(0, 0)}>
      <div className="hero-stage-inner">
        {children}
        {/* Khối pha lê obsidian dựng bằng 8 mặt tam giác CSS */}
        <div className="crystal" aria-hidden="true">
          <div className="crystal-spin">{Array.from({ length: 8 }, (_, i) => <i key={i} />)}</div>
        </div>
      </div>
    </div>
  );
}
