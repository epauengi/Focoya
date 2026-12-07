import type { useBackendReadiness } from "@/api/useBackendReadiness";
import { retryBackendReadiness } from "@/api/backendReadiness";

type Props = { readiness: ReturnType<typeof useBackendReadiness> };

export function BackendReadinessNotice({ readiness }: Props) {
  const { status } = readiness;
  if (status === "ready") return null;
  const waiting = status === "idle" || status === "checking" || status === "slow";
  return (
    <div className="auth-readiness">
      <p role="status" aria-live="polite" aria-atomic="true">
        {waiting && <span className="auth-readiness-spinner" aria-hidden="true" />}
        {status === "unavailable"
          ? "Chưa thể kết nối máy chủ. Vui lòng thử lại."
          : status === "slow"
            ? "Máy chủ đang khởi động. Quá trình này có thể mất khoảng một phút."
            : "Đang kiểm tra kết nối máy chủ..."}
      </p>
      {status === "unavailable" && (
        <button type="button" className="auth-readiness-retry auth-link" onClick={() => void retryBackendReadiness()}>
          Thử lại kết nối
        </button>
      )}
    </div>
  );
}
