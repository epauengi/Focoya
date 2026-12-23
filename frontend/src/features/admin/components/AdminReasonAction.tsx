import { useState } from "react";

type AdminReasonActionProps = {
  triggerLabel: string;
  confirmLabel: string;
  prompt: string;
  placeholder?: string;
  variant?: "danger" | "neutral";
  pending?: boolean;
  onConfirm: (reason: string) => void | Promise<void>;
  disabled?: boolean;
};

export function AdminReasonAction({
  triggerLabel,
  confirmLabel,
  prompt,
  placeholder = "Nhập lý do tối thiểu 5 ký tự để lưu vào nhật ký...",
  variant = "danger",
  pending = false,
  onConfirm,
  disabled = false,
}: AdminReasonActionProps) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");

  async function submit() {
    const trimmed = reason.trim();
    if (trimmed.length < 5) {
      setError("Vui lòng nhập lý do tối thiểu 5 ký tự.");
      return;
    }
    setError("");
    await onConfirm(trimmed);
    setReason("");
    setOpen(false);
  }

  if (!open) {
    return (
      <button
        type="button"
        className={`admin-btn ${variant === "danger" ? "admin-btn--danger" : ""}`}
        onClick={() => setOpen(true)}
        disabled={disabled || pending}
      >
        {triggerLabel}
      </button>
    );
  }

  return (
    <div className={`admin-reason-box ${variant === "neutral" ? "admin-reason-box--neutral" : ""}`}>
      <p className="admin-inline-note" style={{ color: "inherit", fontWeight: 600 }}>
        {prompt}
      </p>
      <textarea
        className="admin-textarea"
        value={reason}
        onChange={(e) => setReason(e.target.value)}
        placeholder={placeholder}
        maxLength={300}
      />
      {error && <p className="admin-inline-error">{error}</p>}
      <div className="admin-row">
        <button
          type="button"
          className={`admin-btn ${variant === "danger" ? "admin-btn--danger-solid" : "admin-btn--primary"}`}
          onClick={() => { void submit(); }}
          disabled={pending}
        >
          {pending ? "Đang xử lý..." : confirmLabel}
        </button>
        <button
          type="button"
          className="admin-btn"
          onClick={() => {
            setOpen(false);
            setReason("");
            setError("");
          }}
          disabled={pending}
        >
          Hủy
        </button>
      </div>
    </div>
  );
}
