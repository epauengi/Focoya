import { useEffect, useRef, useState } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useGSAP } from "@gsap/react";
import {
  PRESENCE_CHAT_PREVIEW,
  PRIVATE_ROOM_PREVIEW,
  SECONDARY_CAPABILITIES,
  getUnicodeInitials,
} from "@/data/homeData";

gsap.registerPlugin(ScrollTrigger, useGSAP);

type CopyStatus = "idle" | "copied" | "failed";

export function CapabilitiesSection() {
  const sectionRef = useRef<HTMLElement>(null);
  const [copyStatus, setCopyStatus] = useState<CopyStatus>("idle");

  useEffect(() => {
    if (copyStatus === "idle") return;
    const timeout = window.setTimeout(() => setCopyStatus("idle"), 2600);
    return () => window.clearTimeout(timeout);
  }, [copyStatus]);

  useGSAP(
    () => {
      const mm = gsap.matchMedia();

      mm.add("(prefers-reduced-motion: no-preference)", () => {
        const rows = gsap.utils.toArray<HTMLElement>(".landing-story-row");
        rows.forEach((row) => {
          gsap.fromTo(
            row,
            { y: 30, opacity: 0 },
            {
              y: 0,
              opacity: 1,
              duration: 0.65,
              ease: "power3.out",
              scrollTrigger: {
                trigger: row,
                start: "top 82%",
                once: true,
              },
            },
          );
        });
      });
    },
    { scope: sectionRef },
  );

  async function handleCopySampleCode() {
    if (!navigator.clipboard?.writeText) {
      setCopyStatus("failed");
      return;
    }
    try {
      await navigator.clipboard.writeText(PRIVATE_ROOM_PREVIEW.inviteCode);
      setCopyStatus("copied");
    } catch {
      setCopyStatus("failed");
    }
  }

  const copyLabel =
    copyStatus === "copied"
      ? "Đã sao chép mã minh họa"
      : copyStatus === "failed"
        ? "Không thể tự sao chép"
        : "Sao chép mã minh họa";

  return (
    <section ref={sectionRef} className="landing-section" id="features">
      <div className="landing-shell">
        <div className="landing-features-head">
          <h2 className="landing-section-heading">
            Tập trung sâu hơn khi biết có người ngồi học cạnh bên
          </h2>
          <p className="landing-section-lead">
            Mọi công cụ trong phòng học đều phục vụ một mục tiêu duy nhất: giúp bạn vào bàn nhanh và giữ mạch học bền bỉ.
          </p>
        </div>

        <div className="landing-story-stack">
          <article className="landing-story-row">
            <div className="landing-vignette" aria-label="Minh họa danh sách người ngồi cùng bàn và khung chat phòng">
              <div className="landing-vignette-head">
                <span className="landing-vignette-title">{PRESENCE_CHAT_PREVIEW.roomTitle}</span>
                <span className="landing-vignette-sub">Minh họa · 3 thành viên</span>
              </div>

              <ul className="landing-vignette-seats">
                {PRESENCE_CHAT_PREVIEW.seats.map((seat) => (
                  <li
                    key={seat.name}
                    className={`landing-vignette-seat${seat.isCurrentUser ? " landing-vignette-seat--self" : ""}`}
                  >
                    <span
                      className={`landing-vignette-avatar${seat.isCurrentUser ? " landing-vignette-avatar--self" : ""}`}
                      aria-hidden="true"
                    >
                      {getUnicodeInitials(seat.name)}
                    </span>
                    <div className="landing-vignette-seat-text">
                      <span className="landing-vignette-name">{seat.name}</span>
                      <span
                        className={`landing-vignette-status${seat.status === "Nghỉ ngắn" ? " landing-vignette-status--break" : ""}`}
                      >
                        {seat.status}
                      </span>
                    </div>
                  </li>
                ))}
              </ul>

              <div className="landing-vignette-divider" />

              <ul className="landing-vignette-chat">
                {PRESENCE_CHAT_PREVIEW.messages.map((message) => (
                  <li key={`${message.sender}-${message.time}`} className="landing-vignette-msg">
                    <div className="landing-vignette-msg-meta">
                      <span className="landing-vignette-sender">{message.sender}</span>
                      <span className="landing-vignette-time">{message.time}</span>
                    </div>
                    <p className="landing-vignette-msg-body">{message.content}</p>
                  </li>
                ))}
              </ul>
            </div>

            <div className="landing-story-copy">
              <h3 className="landing-story-title">Hiện diện cùng bàn không cần camera</h3>
              <p className="landing-story-desc">
                Bạn thấy những người đang học cùng phòng qua tên, ảnh đại diện và trạng thái Đang học hay Nghỉ ngắn đồng bộ trực tiếp với nhịp Pomodoro. Khung chat chữ gọn ở góc dưới đủ để chào nhau đầu buổi hoặc chia sẻ tiến độ mà không làm loãng sự tập trung.
              </p>
            </div>
          </article>

          <article className="landing-story-row landing-story-row--reverse">
            <div className="landing-story-copy">
              <h3 className="landing-story-title">Phòng riêng bằng mã mời, lưu tiến trình thật</h3>
              <p className="landing-story-desc">
                Chọn phòng công khai ở trang Khám phá để ngồi học ngay, hoặc tạo tối đa hai phòng riêng và gửi mã mời cho nhóm học cùng lớp. Mỗi phiên tập trung hoàn thành được ghi nhận thời lượng thực tế lên hồ sơ để cộng điểm kinh nghiệm (XP) và cấp độ.
              </p>
            </div>

            <div className="landing-vignette" aria-label="Minh họa phòng riêng theo mã mời và kết quả phiên học">
              <div className="landing-vignette-head">
                <span className="landing-vignette-title">{PRIVATE_ROOM_PREVIEW.roomName}</span>
                <span className="landing-vignette-sub">Minh họa · Phòng riêng</span>
              </div>

              <div className="landing-invite-row">
                <div className="landing-invite-code-block">
                  <span className="landing-invite-label">Mã mời minh họa</span>
                  <span className="landing-invite-code">{PRIVATE_ROOM_PREVIEW.inviteCode}</span>
                </div>
                <button
                  type="button"
                  className="landing-invite-copy"
                  onClick={() => {
                    void handleCopySampleCode();
                  }}
                >
                  {copyLabel}
                </button>
              </div>
              <p className="landing-invite-hint">
                {copyStatus === "failed"
                  ? "Trình duyệt không cho phép tự sao chép; hãy chọn trực tiếp mã minh họa ở trên."
                  : "Mã minh họa giao diện; bạn sẽ nhận mã riêng khi tạo phòng sau khi đăng nhập."}
              </p>

              <div className="landing-vignette-divider" />

              <div className="landing-progress-row">
                <div className="landing-progress-meta">
                  <span className="landing-progress-value">
                    {PRIVATE_ROOM_PREVIEW.completedMinutes} phút hoàn thành
                  </span>
                  <span className="landing-progress-xp">
                    +{PRIVATE_ROOM_PREVIEW.earnedXp} điểm kinh nghiệm · {PRIVATE_ROOM_PREVIEW.levelLabel}
                  </span>
                </div>
                <div className="landing-progress-track" aria-hidden="true">
                  <span
                    className="landing-progress-fill"
                    style={{ width: `${PRIVATE_ROOM_PREVIEW.levelProgressPercent}%` }}
                  />
                </div>
              </div>
            </div>
          </article>
        </div>

        <ul className="landing-anchor-grid">
          {SECONDARY_CAPABILITIES.map((item) => (
            <li key={item.id} className="landing-anchor-item">
              <h3 className="landing-anchor-title">{item.title}</h3>
              <p className="landing-anchor-desc">{item.description}</p>
            </li>
          ))}
        </ul>
      </div>

      <div className="landing-sr-only" role="status" aria-live="polite">
        {copyStatus === "copied"
          ? `Đã sao chép mã minh họa ${PRIVATE_ROOM_PREVIEW.inviteCode}.`
          : copyStatus === "failed"
            ? "Không thể tự sao chép mã minh họa trên trình duyệt này."
            : ""}
      </div>
    </section>
  );
}
