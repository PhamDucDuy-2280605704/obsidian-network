"use client";

import { useState, useTransition } from "react";
import styles from "@/components/admin/admin.module.css";
import { adminSearchNotificationRecipients } from "@/app/admin/notifications/actions";

type Recipient = { id: string; email: string };
type RecipientMode = "" | "all" | "specific";

export function NotificationRecipientPicker() {
  const [mode, setMode] = useState<RecipientMode>("");
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<Recipient[]>([]);
  const [selected, setSelected] = useState<Recipient | null>(null);
  const [page, setPage] = useState(1);
  const [hasNextPage, setHasNextPage] = useState(false);
  const [error, setError] = useState("");
  const [scanLimitReached, setScanLimitReached] = useState(false);
  const [isPending, startTransition] = useTransition();

  function searchRecipients(nextPage: number) {
    const term = query.trim();
    if (term.length < 2) {
      setError("Nhập ít nhất 2 ký tự email để tìm người nhận.");
      setResults([]);
      setHasNextPage(false);
      return;
    }

    setError("");
    startTransition(() => {
      void adminSearchNotificationRecipients(term, nextPage)
        .then((response) => {
          if (response.error) {
            setResults([]);
            setHasNextPage(false);
            setError("Không thể tìm danh sách Auth Users. Hãy thử lại.");
            return;
          }
          setResults(response.users);
          setPage(nextPage);
          setHasNextPage(response.hasNextPage);
          setScanLimitReached(response.scanLimitReached);
          if (response.users.length === 0) setError("Không tìm thấy email phù hợp.");
        })
        .catch(() => {
          setResults([]);
          setHasNextPage(false);
          setError("Không thể tìm danh sách Auth Users. Hãy thử lại.");
        });
    });
  }

  function changeMode(nextMode: RecipientMode) {
    setMode(nextMode);
    setSelected(null);
    setError("");
    if (nextMode !== "specific") {
      setResults([]);
      setHasNextPage(false);
    }
  }

  return (
    <div style={{ display: "grid", gap: 12 }}>
      <fieldset style={{ display: "flex", flexWrap: "wrap", gap: 18, margin: 0, padding: 0, border: 0 }}>
        <legend style={{ marginBottom: 8, color: "#b9b4c8", fontSize: "var(--on-size-support)", fontWeight: 650 }}>Chọn phạm vi người nhận (bắt buộc)</legend>
        <label style={{ display: "inline-flex", alignItems: "center", gap: 8, color: "#e3deef", fontSize: "var(--on-size-support)" }}>
          <input type="radio" name="recipient_mode_choice" checked={mode === "all"} onChange={() => changeMode("all")} />
          Toàn bộ người dùng
        </label>
        <label style={{ display: "inline-flex", alignItems: "center", gap: 8, color: "#e3deef", fontSize: "var(--on-size-support)" }}>
          <input type="radio" name="recipient_mode_choice" checked={mode === "specific"} onChange={() => changeMode("specific")} />
          Một tài khoản cụ thể
        </label>
      </fieldset>

      <input type="hidden" name="recipient_mode" value={mode} />
      <input type="hidden" name="target_user_id" value={mode === "specific" ? selected?.id ?? "" : ""} />

      {mode === "all" && <p className={styles.tableNote}>Thông báo sẽ được phát đến toàn bộ người dùng.</p>}

      {mode === "specific" && (
        <div style={{ display: "grid", gap: 10 }}>
          <label className={styles.field}>
            Tìm người nhận theo email
            <input
              value={query}
              maxLength={120}
              onChange={(event) => {
                setQuery(event.target.value);
                setResults([]);
                setSelected(null);
                setHasNextPage(false);
                setError("");
              }}
              placeholder="Nhập một phần email, tối thiểu 2 ký tự"
            />
          </label>
          <div className={styles.userActions}>
            <button type="button" className={styles.actionButton} disabled={isPending || query.trim().length < 2} onClick={() => searchRecipients(1)}>
              {isPending ? "Đang tìm..." : "Tìm tài khoản"}
            </button>
            {selected && <span className={styles.chip}>Đã chọn: {selected.email}</span>}
          </div>
          {error && <p className="auth-feedback auth-feedback--error" role="status">{error}</p>}
          {results.length > 0 && (
            <div style={{ display: "grid", gap: 6, padding: 10, border: "1px solid rgba(255,255,255,.12)", borderRadius: 8, background: "rgba(255,255,255,.02)" }}>
              {results.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className={styles.actionButton}
                  aria-pressed={selected?.id === item.id}
                  onClick={() => { setSelected(item); setError(""); }}
                  style={{ display: "flex", justifyContent: "space-between", alignItems: "center", minHeight: 38, textAlign: "left" }}
                >
                  <span>{item.email}</span><span>{selected?.id === item.id ? "Đã chọn" : "Chọn"}</span>
                </button>
              ))}
              <div className={styles.pager}>
                <span>Trang kết quả {page}</span>
                <span className={styles.pagerLinks}>
                  <button type="button" className={page > 1 ? styles.pagerLink : `${styles.pagerLink} ${styles.pagerDisabled}`} disabled={page <= 1 || isPending} onClick={() => searchRecipients(page - 1)}>← Trước</button>
                  <button type="button" className={hasNextPage ? styles.pagerLink : `${styles.pagerLink} ${styles.pagerDisabled}`} disabled={!hasNextPage || isPending} onClick={() => searchRecipients(page + 1)}>Sau →</button>
                </span>
              </div>
              {scanLimitReached && <p className={styles.tableNote}>Đã chạm giới hạn quét an toàn. Hãy nhập email cụ thể hơn để thu hẹp kết quả.</p>}
            </div>
          )}
          {!selected && <p className={styles.tableNote}>Chọn một email trong kết quả trước khi phát thông báo.</p>}
        </div>
      )}

      <button className="button button--light" type="submit" disabled={mode === "" || (mode === "specific" && !selected) || isPending}>
        Phát thông báo
      </button>
    </div>
  );
}
