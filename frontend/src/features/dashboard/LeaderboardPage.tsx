import { useMemo } from "react";
import { Link } from "react-router";
import { useQuery } from "@tanstack/react-query";
import { Flame, LayoutDashboard, Trophy } from "lucide-react";
import { ProfileAvatar } from "../profile/ProfileAvatar";
import { formatDuration, getBrowserTimeZone } from "../history/history";
import { formatShortDate } from "./dashboard";
import { weeklyLeaderboardQuery } from "./dashboardQueries";
import "./dashboard.css";

export function LeaderboardPage() {
  const timeZone = useMemo(() => getBrowserTimeZone(), []);
  const result = useQuery(weeklyLeaderboardQuery(20, timeZone));
  const data = result.data;
  const entries = data?.entries ?? [];
  const me = data?.currentUserEntry ?? null;

  return (
    <main id="room-main" className="rooms-container">
      <div className="rooms-intro">
        <div>
          <h1>Bảng xếp hạng tuần</h1>
          <p>
            Xếp hạng theo tổng thời gian tập trung hoàn thành trong tuần
            {data ? ` (${formatShortDate(data.weekStart)} – ${formatShortDate(data.weekEnd)})` : ""}.
          </p>
        </div>
        <div className="dash-header-actions">
          <Link className="dash-link-btn" to="/dashboard">
            <LayoutDashboard size={16} strokeWidth={2} aria-hidden="true" />
            <span>Về Dashboard</span>
          </Link>
        </div>
      </div>

      {result.isPending ? (
        <div className="lb-list" role="status" aria-label="Đang tải bảng xếp hạng tuần">
          <div className="dash-skeleton" />
          <div className="dash-skeleton" />
          <div className="dash-skeleton" />
          <div className="dash-skeleton" />
        </div>
      ) : result.isError ? (
        <section className="rooms-empty" role="alert">
          <h2>Không tải được bảng xếp hạng</h2>
          <p>{result.error?.message ?? "Vui lòng thử lại."}</p>
          <button type="button" className="rooms-button" onClick={() => result.refetch()}>
            Thử lại
          </button>
        </section>
      ) : (
        <>
          <section className="lb-me-banner" aria-label="Vị trí của bạn tuần này">
            <div className="lb-me-left">
              <span className={`lb-rank${me && me.rank <= 3 ? ` lb-rank--${me.rank}` : ""}`}>
                {me ? `#${me.rank}` : "—"}
              </span>
              <div>
                <strong style={{ display: "block", fontSize: 15 }}>
                  {me ? "Vị trí hiện tại của bạn" : "Bạn chưa có mặt trên bảng xếp hạng tuần này"}
                </strong>
                <span style={{ fontSize: 13, color: "var(--rooms-muted)" }}>
                  {me
                    ? `${formatDuration(me.totalMinutes)} tập trung · ${me.completedSessions} phiên hoàn thành`
                    : "Hoàn thành ít nhất 1 phiên học trong tuần để xuất hiện trên bảng xếp hạng."}
                </span>
              </div>
            </div>
            <Link className="rooms-button" to="/rooms">
              Vào phòng học ngay
            </Link>
          </section>

          {entries.length === 0 ? (
            <section className="rooms-empty">
              <h2>Tuần này chưa có ai ghi nhận phiên học</h2>
              <p>Hãy là người đầu tiên dẫn đầu bảng xếp hạng tuần này bằng một phiên Pomodoro!</p>
              <Link className="rooms-button" to="/rooms">
                Khám phá phòng học
              </Link>
            </section>
          ) : (
            <ol className="lb-list" aria-label="Danh sách xếp hạng tuần">
              {entries.map((entry) => (
                <li
                  key={entry.userId}
                  className={`lb-row${entry.currentUser ? " lb-row--me" : ""}`}
                >
                  <span
                    className={`lb-rank${entry.rank <= 3 ? ` lb-rank--${entry.rank}` : ""}`}
                    aria-label={`Hạng ${entry.rank}`}
                  >
                    {entry.rank === 1 ? (
                      <Trophy size={18} strokeWidth={2.2} aria-hidden="true" />
                    ) : (
                      `#${entry.rank}`
                    )}
                  </span>

                  <div className="lb-user">
                    <ProfileAvatar
                      className="lb-avatar"
                      avatarKey={entry.avatarKey}
                      displayName={entry.displayName}
                    />
                    <div className="lb-user-meta">
                      <strong>
                        {entry.displayName}
                        {entry.currentUser ? " (Bạn)" : ""}
                      </strong>
                      <span>
                        Lv.{entry.level} · {entry.levelTitle}
                      </span>
                    </div>
                  </div>

                  <span className="lb-streak" title="Chuỗi học hiện tại">
                    <Flame size={14} strokeWidth={2.2} aria-hidden="true" />
                    {entry.currentStreak} ngày
                  </span>

                  <div className="lb-minutes">
                    <strong>{formatDuration(entry.totalMinutes)}</strong>
                    <span>{entry.completedSessions} phiên</span>
                  </div>
                </li>
              ))}
            </ol>
          )}
        </>
      )}
    </main>
  );
}
