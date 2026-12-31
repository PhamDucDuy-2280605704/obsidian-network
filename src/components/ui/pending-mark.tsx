"use client";

import { useFormStatus } from "react-dom";

// Vòng xoay nhỏ trong nút gửi: chỉ hiện khi Server Action của form đang chạy.
export function PendingMark() {
  const { pending } = useFormStatus();
  return pending ? <span className="pending-mark" data-pending role="status" aria-label="Đang xử lý" /> : null;
}
