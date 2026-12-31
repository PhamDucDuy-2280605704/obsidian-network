"use client";

import { useEffect } from "react";

const TARGETS = ".section-heading, .feature-card, .principles-copy, .principles-list article, .workflow-card, .closing-panel";

// Cho từng khối hiện lần lượt khi cuộn tới. Không có JavaScript thì nội dung vẫn hiển thị bình thường.
export function ScrollReveal() {
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const timers = new Set<number>();
    const clear = (el: HTMLElement) => {
      el.classList.remove("rv", "rv-in");
      el.style.removeProperty("--rv-delay");
    };
    const observer = new IntersectionObserver((entries) => {
      entries.filter((entry) => entry.isIntersecting).forEach((entry, order) => {
        const el = entry.target as HTMLElement;
        observer.unobserve(el);
        // Các khối cùng lọt vào màn hình thì cách nhau 160ms
        el.style.setProperty("--rv-delay", `${order * 160}ms`);
        el.classList.add("rv-in");
        // Hiện xong thì gỡ lớp để hiệu ứng rê chuột hoạt động lại
        timers.add(window.setTimeout(() => clear(el), 800 + order * 160));
      });
    }, { rootMargin: "0px 0px -12% 0px" });
    const items = Array.from(document.querySelectorAll<HTMLElement>(TARGETS))
      .filter((el) => el.getBoundingClientRect().top > window.innerHeight);
    items.forEach((el) => {
      el.classList.add("rv");
      observer.observe(el);
    });
    return () => {
      observer.disconnect();
      timers.forEach((id) => window.clearTimeout(id));
      items.forEach(clear);
    };
  }, []);
  return null;
}
