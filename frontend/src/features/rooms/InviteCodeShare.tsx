import { useEffect, useId, useRef, useState } from "react";
import "./private-rooms.css";

type CopyState = "idle" | "copied" | "fallback";

export function InviteCodeShare({
  inviteCode,
  roomName,
  compact = false,
}: {
  inviteCode: string | null | undefined;
  roomName?: string;
  compact?: boolean;
}) {
  const inputId = useId();
  const hintId = useId();
  const codeRef = useRef<HTMLInputElement>(null);
  const mountedRef = useRef(true);
  const attemptRef = useRef(0);
  const [copyState, setCopyState] = useState<CopyState>("idle");

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    attemptRef.current += 1;
    setCopyState("idle");
  }, [inviteCode]);

  if (!inviteCode) {
    return <p className="prooms-hint">Chưa có mã mời cho phòng này.</p>;
  }

  const code = inviteCode;

  async function handleCopy() {
    const attemptId = ++attemptRef.current;
    const clipboard = typeof navigator !== "undefined" ? navigator.clipboard : undefined;
    if (!clipboard || typeof clipboard.writeText !== "function") {
      setCopyState("fallback");
      codeRef.current?.focus();
      codeRef.current?.select();
      return;
    }

    try {
      await clipboard.writeText(code);
      if (!mountedRef.current || attemptRef.current !== attemptId) return;
      setCopyState("copied");
    } catch {
      if (!mountedRef.current || attemptRef.current !== attemptId) return;
      setCopyState("fallback");
      codeRef.current?.focus();
      codeRef.current?.select();
    }
  }

  const inputLabel = roomName ? `Mã mời của phòng ${roomName}` : "Mã mời phòng riêng";

  return (
    <div className="prooms-share">
      {!compact && (
        <label className="prooms-label" htmlFor={inputId}>
          Mã mời phòng riêng
        </label>
      )}
      <div className="prooms-share-row">
        <input
          id={inputId}
          ref={codeRef}
          className="prooms-code-input"
          type="text"
          readOnly
          value={code}
          aria-label={inputLabel}
          aria-describedby={hintId}
          onFocus={(event) => event.currentTarget.select()}
          onClick={(event) => event.currentTarget.select()}
        />
        <button
          type="button"
          className={`prooms-secondary prooms-button-sm prooms-copy-btn${copyState === "copied" ? " prooms-copy-btn--copied" : ""}`}
          onClick={() => {
            void handleCopy();
          }}
        >
          {copyState === "copied" ? (
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <polyline points="20 6 9 17 4 12" />
            </svg>
          ) : (
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <rect width="14" height="14" x="8" y="8" rx="2" ry="2" />
              <path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2" />
            </svg>
          )}
          <span>{copyState === "copied" ? "Đã sao chép" : "Sao chép mã"}</span>
        </button>
      </div>
      {copyState === "copied" && (
        <p className="prooms-share-feedback" role="status">
          Đã sao chép mã mời.
        </p>
      )}
      {copyState === "fallback" && (
        <p className="prooms-share-feedback prooms-share-feedback--fallback" role="status">
          Hãy chọn ô mã và nhấn Ctrl+C để sao chép.
        </p>
      )}
      <p id={hintId} className="prooms-privacy-hint">
        Bất kỳ ai có mã này đều có thể vào phòng.
      </p>
    </div>
  );
}
