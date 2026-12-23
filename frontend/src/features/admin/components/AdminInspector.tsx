import { useEffect, type ReactNode } from "react";
import { X } from "lucide-react";

type AdminInspectorProps = {
  title: string;
  subtitle?: string;
  onClose: () => void;
  children: ReactNode;
};

export function AdminInspector({ title, subtitle, onClose, children }: AdminInspectorProps) {
  useEffect(() => {
    function handleKey(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
    }
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [onClose]);

  return (
    <>
      <div className="admin-backdrop" onClick={onClose} aria-hidden="true" />
      <aside className="admin-inspector" aria-label={title}>
        <div className="admin-inspector-head">
          <div style={{ minWidth: 0 }}>
            <h2>{title}</h2>
            {subtitle && <p>{subtitle}</p>}
          </div>
          <button
            type="button"
            className="admin-btn admin-btn--sm"
            onClick={onClose}
            aria-label="Đóng bảng chi tiết"
          >
            <X size={16} aria-hidden="true" />
          </button>
        </div>
        <div className="admin-inspector-body">{children}</div>
      </aside>
    </>
  );
}
