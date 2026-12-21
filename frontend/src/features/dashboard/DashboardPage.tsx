import { useEffect, useId, useMemo, useState, type FormEvent } from "react";
import { Link, useLocation } from "react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  Award,
  BookOpen,
  Clock,
  Flame,
  History,
  Moon,
  Shirt,
  Sparkles,
  Sprout,
  Target,
  Trophy,
  Zap,
} from "lucide-react";
import { useRoomPreferences } from "../rooms/RoomsLayout";
import {
  STATUS_META,
  formatDuration,
  formatSessionDate,
  formatSessionTimeRange,
  getBrowserTimeZone,
} from "../history/history";
import {
  buildHeatmapCalendar,
  computeProgressPercent,
  formatHourRange,
  formatShortDate,
} from "./dashboard";
import {
  badgesCatalogQuery,
  dashboardHeatmapQuery,
  dashboardKeys,
  dashboardRecentSessionsQuery,
  dashboardStudyTimeQuery,
  dashboardSummaryQuery,
  myBadgesQuery,
  updateDailyGoal,
} from "./dashboardQueries";
import "../history/history.css";
import "./dashboard.css";

const CHART_RANGES = [7, 14, 30] as const;
type ChartRange = typeof CHART_RANGES[number];

const HEATMAP_LEGEND = [
  { level: 0, label: "0 phút (không học)" },
  { level: 1, label: "1 – 24 phút" },
  { level: 2, label: "25 – 59 phút" },
  { level: 3, label: "60 – 119 phút" },
  { level: 4, label: "Từ 120 phút trở lên" },
] as const;

function renderBadgeIcon(iconKey: string | null) {
  switch (iconKey) {
    case "sprout":
      return <Sprout size={18} strokeWidth={2} aria-hidden="true" />;
    case "book-open":
      return <BookOpen size={18} strokeWidth={2} aria-hidden="true" />;
    case "flame":
      return <Flame size={18} strokeWidth={2} aria-hidden="true" />;
    case "moon":
      return <Moon size={18} strokeWidth={2} aria-hidden="true" />;
    case "zap":
      return <Zap size={18} strokeWidth={2} aria-hidden="true" />;
    default:
      return <Award size={18} strokeWidth={2} aria-hidden="true" />;
  }
}

export function DashboardPage() {
  const timeZone = useMemo(() => getBrowserTimeZone(), []);
  const { hash } = useLocation();
  const queryClient = useQueryClient();
  const { notify } = useRoomPreferences();
  const goalInputId = useId();

  useEffect(() => {
    if (hash === "#badges") {
      document.getElementById("badges")?.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }, [hash]);

  const [chartDays, setChartDays] = useState<ChartRange>(7);
  const [goalDraft, setGoalDraft] = useState<string>("");
  const [goalError, setGoalError] = useState<string>("");

  const summaryQuery = useQuery(dashboardSummaryQuery(timeZone));
  const studyTimeQuery = useQuery(dashboardStudyTimeQuery(chartDays, timeZone));
  const heatmapQuery = useQuery(dashboardHeatmapQuery(365, timeZone));
  const recentQuery = useQuery(dashboardRecentSessionsQuery(5, timeZone));
  const badgesCatalog = useQuery(badgesCatalogQuery());
  const myBadges = useQuery(myBadgesQuery());

  const goalMutation = useMutation({
    mutationFn: updateDailyGoal,
    onSuccess: (res) => {
      setGoalDraft("");
      setGoalError("");
      void queryClient.invalidateQueries({ queryKey: dashboardKeys.all });
      notify(`Đã cập nhật mục tiêu ngày thành ${res.dailyGoalMinutes} phút.`);
    },
    onError: (err: Error) => {
      setGoalError(err.message || "Không cập nhật được mục tiêu.");
    },
  });

  const summary = summaryQuery.data;
  const chartData = useMemo(
    () =>
      (studyTimeQuery.data?.daily ?? []).map((item) => ({
        date: item.date,
        label: formatShortDate(item.date),
        minutes: item.totalMinutes,
        sessions: item.completedSessions,
      })),
    [studyTimeQuery.data],
  );

  const heatmapCalendar = useMemo(
    () => buildHeatmapCalendar(heatmapQuery.data?.days ?? []),
    [heatmapQuery.data],
  );

  const unlockedByCode = useMemo(() => {
    const map = new Map<string, string>();
    for (const badge of myBadges.data ?? []) {
      map.set(badge.code, badge.unlockedAt);
    }
    return map;
  }, [myBadges.data]);

  function handleGoalSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const rawValue = goalDraft.trim() || String(summary?.dailyGoalMinutes ?? 60);
    const parsed = Number.parseInt(rawValue, 10);
    if (!Number.isInteger(parsed) || parsed < 15 || parsed > 720) {
      setGoalError("Mục tiêu ngày phải nằm trong khoảng 15 đến 720 phút.");
      return;
    }
    setGoalError("");
    goalMutation.mutate(parsed);
  }

  const dailyPct = summary ? computeProgressPercent(summary.todayMinutes, summary.dailyGoalMinutes) : 0;
  const weeklyPct = summary ? computeProgressPercent(summary.weekMinutes, summary.weeklyGoalMinutes) : 0;
  const goalMetDays = useMemo(() => {
    if (!summary || !studyTimeQuery.data) return 0;
    return studyTimeQuery.data.daily.filter((day) => day.totalMinutes >= summary.dailyGoalMinutes).length;
  }, [summary, studyTimeQuery.data]);
  const levelSpan = summary ? Math.max(1, summary.nextLevelXp - summary.currentLevelMinXp) : 100;
  const levelProgress = summary
    ? computeProgressPercent(summary.totalXp - summary.currentLevelMinXp, levelSpan)
    : 0;

  return (
    <main id="room-main" className="rooms-container">
      <div className="rooms-intro">
        <div>
          <h1>Dashboard học tập</h1>
          <p>
            Theo dõi thời gian tập trung, chuỗi học, mục tiêu tuần và tiến trình huy hiệu của bạn.
          </p>
        </div>
        <div className="dash-header-actions">
          <Link className="dash-link-btn" to="/character">
            <Shirt size={16} strokeWidth={2} aria-hidden="true" />
            <span>Tủ đồ nhân vật</span>
          </Link>
          <Link className="dash-link-btn" to="/leaderboard">
            <Trophy size={16} strokeWidth={2} aria-hidden="true" />
            <span>Bảng xếp hạng tuần</span>
          </Link>
          <Link className="dash-link-btn" to="/history">
            <History size={16} strokeWidth={2} aria-hidden="true" />
            <span>Lịch sử học</span>
          </Link>
        </div>
      </div>

      {/* 1. Hàng KPI 4 chỉ số chính */}
      {summaryQuery.isPending ? (
        <div className="dash-kpi-grid" role="status" aria-label="Đang tải tổng quan Dashboard">
          <div className="dash-skeleton" />
          <div className="dash-skeleton" />
          <div className="dash-skeleton" />
          <div className="dash-skeleton" />
        </div>
      ) : summaryQuery.isError ? (
        <section className="rooms-empty" role="alert" style={{ marginBottom: 24 }}>
          <h2>Không tải được tổng quan Dashboard</h2>
          <p>{summaryQuery.error?.message ?? "Vui lòng thử lại."}</p>
          <button type="button" className="rooms-button" onClick={() => summaryQuery.refetch()}>
            Thử lại
          </button>
        </section>
      ) : summary ? (
        <section className="dash-kpi-grid" aria-label="Chỉ số học tập chính">
          <article className="dash-kpi">
            <div className="dash-kpi-top">
              <span>Hôm nay</span>
              <Clock size={16} strokeWidth={2} aria-hidden="true" />
            </div>
            <strong className="dash-kpi-value">{formatDuration(summary.todayMinutes)}</strong>
            <div className="dash-progress" aria-label={`Tiến độ mục tiêu ngày ${dailyPct}%`}>
              <div
                className={`dash-progress-fill${summary.dailyGoalReached ? " dash-progress-fill--done" : ""}`}
                style={{ width: `${dailyPct}%` }}
              />
            </div>
            <span className="dash-kpi-sub">
              Mục tiêu ngày: {summary.dailyGoalMinutes}p ({dailyPct}%)
            </span>
          </article>

          <article className="dash-kpi">
            <div className="dash-kpi-top">
              <span>Tuần này</span>
              <Target size={16} strokeWidth={2} aria-hidden="true" />
            </div>
            <strong className="dash-kpi-value">{formatDuration(summary.weekMinutes)}</strong>
            <div className="dash-progress" aria-label={`Tiến độ mục tiêu tuần ${weeklyPct}%`}>
              <div
                className={`dash-progress-fill${summary.weeklyGoalReached ? " dash-progress-fill--done" : ""}`}
                style={{ width: `${weeklyPct}%` }}
              />
            </div>
            <span className="dash-kpi-sub">
              Weekly goal: {formatDuration(summary.weeklyGoalMinutes)} ({weeklyPct}%)
            </span>
          </article>

          <article className="dash-kpi">
            <div className="dash-kpi-top">
              <span>Chuỗi học</span>
              <Flame size={16} strokeWidth={2} aria-hidden="true" />
            </div>
            <strong className="dash-kpi-value">{summary.currentStreak} ngày</strong>
            <span className="dash-kpi-sub">
              Kỷ lục: {summary.longestStreak} ngày · {summary.totalCompletedSessions} phiên hoàn thành
            </span>
          </article>

          <article className="dash-kpi">
            <div className="dash-kpi-top">
              <span>
                Lv.{summary.level} · {summary.levelTitle}
              </span>
              <Sparkles size={16} strokeWidth={2} aria-hidden="true" />
            </div>
            <strong className="dash-kpi-value">{summary.totalXp} XP</strong>
            <div className="dash-progress" aria-label={`Tiến độ lên cấp ${levelProgress}%`}>
              <div className="dash-progress-fill" style={{ width: `${levelProgress}%` }} />
            </div>
            <span className="dash-kpi-sub">
              Còn {summary.xpToNextLevel} XP lên Lv.{summary.level + 1} · {summary.badgesCount} huy hiệu
            </span>
          </article>
        </section>
      ) : null}

      {/* 2. Biểu đồ Recharts + Weekly Goal + Insights */}
      <section className="dash-panel" aria-label="Biểu đồ thời gian học">
        <div className="dash-panel-head">
          <div>
            <h2>Thời gian học theo ngày</h2>
            <p>
              {studyTimeQuery.data
                ? `Tổng ${formatDuration(studyTimeQuery.data.totalMinutes)} trong ${chartDays} ngày qua (${studyTimeQuery.data.completedSessions} phiên hoàn thành)`
                : "Thống kê số phút tập trung hoàn thành mỗi ngày"}
            </p>
          </div>

          <div className="dash-segmented" role="group" aria-label="Chọn số ngày hiển thị">
            {CHART_RANGES.map((days) => (
              <button
                key={days}
                type="button"
                className={chartDays === days ? "is-active" : ""}
                aria-pressed={chartDays === days}
                onClick={() => setChartDays(days)}
              >
                {days} ngày
              </button>
            ))}
          </div>
        </div>

        {studyTimeQuery.isPending ? (
          <div className="dash-skeleton" style={{ height: 280 }} role="status" aria-label="Đang tải biểu đồ" />
        ) : studyTimeQuery.isError ? (
          <div className="rooms-empty" role="alert">
            <p>{studyTimeQuery.error?.message ?? "Không tải được dữ liệu biểu đồ."}</p>
            <button type="button" className="rooms-button" onClick={() => studyTimeQuery.refetch()}>
              Thử lại
            </button>
          </div>
        ) : (
          <div className="dash-chart-layout">
            <div className="dash-chart-box">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData} margin={{ top: 8, right: 12, left: -12, bottom: 4 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#cbd5e1" vertical={false} />
                  <XAxis
                    dataKey="label"
                    tick={{ fill: "#4c566c", fontSize: 12 }}
                    axisLine={{ stroke: "#cbd5e1" }}
                    tickLine={false}
                  />
                  <YAxis
                    tick={{ fill: "#4c566c", fontSize: 12 }}
                    axisLine={false}
                    tickLine={false}
                    unit="p"
                  />
                  <Tooltip
                    cursor={{ fill: "#dbe6fb66" }}
                    formatter={(value: unknown) => [`${String(value ?? 0)} phút`, "Thời gian học"]}
                    labelFormatter={(label: unknown) => `Ngày ${String(label ?? "")}`}
                    contentStyle={{
                      borderRadius: 12,
                      border: "1px solid #cbd5e1",
                      backgroundColor: "#ffffff",
                      fontSize: 13,
                    }}
                  />
                  <Bar dataKey="minutes" fill="#1d4ed8" radius={[8, 8, 0, 0]} maxBarSize={38} />
                </BarChart>
              </ResponsiveContainer>
            </div>

            <div className="dash-insights">
              <div className="dash-insight-item">
                <span className="dash-insight-label">
                  <Sparkles size={14} aria-hidden="true" />
                  Phòng yêu thích
                </span>
                <div className="dash-insight-value">
                  {summary?.favoriteRoom ? summary.favoriteRoom.roomName : "Chưa có dữ liệu"}
                </div>
                <div className="dash-insight-meta">
                  {summary?.favoriteRoom
                    ? `${formatDuration(summary.favoriteRoom.totalMinutes)} · ${summary.favoriteRoom.completedSessions} phiên`
                    : "Hoàn thành phiên học để xem thống kê"}
                </div>
              </div>

              <div className="dash-insight-item">
                <span className="dash-insight-label">
                  <Clock size={14} aria-hidden="true" />
                  Khung giờ tập trung nhất
                </span>
                <div className="dash-insight-value">
                  {summary?.peakHour ? formatHourRange(summary.peakHour.hour) : "Chưa có dữ liệu"}
                </div>
                <div className="dash-insight-meta">
                  {summary?.peakHour
                    ? `${formatDuration(summary.peakHour.totalMinutes)} · ${summary.peakHour.completedSessions} phiên`
                    : `Múi giờ: ${timeZone}`}
                </div>
              </div>
            </div>
          </div>
        )}

        {summary && (
          <form className="dash-goal-form" onSubmit={handleGoalSubmit} noValidate>
            <label htmlFor={goalInputId}>Chỉnh mục tiêu mỗi ngày (phút):</label>
            <input
              id={goalInputId}
              type="number"
              min={15}
              max={720}
              step={5}
              value={goalDraft !== "" ? goalDraft : String(summary.dailyGoalMinutes)}
              onChange={(e) => {
                setGoalDraft(e.target.value);
                setGoalError("");
              }}
            />
            <button type="submit" className="dash-goal-save" disabled={goalMutation.isPending}>
              {goalMutation.isPending ? "Đang lưu..." : "Lưu mục tiêu"}
            </button>
            <span className="dash-goal-hint">
              Đạt mục tiêu ngày nhận +20 XP
              {studyTimeQuery.data ? ` · Đạt ${goalMetDays}/${chartDays} ngày gần đây` : ""}
            </span>
            {goalError && (
              <span className="dash-goal-error" role="alert">
                {goalError}
              </span>
            )}
          </form>
        )}
      </section>

      {/* 3. Heatmap hoạt động */}
      <section className="dash-panel" aria-label="Heatmap hoạt động học tập">
        <div className="dash-panel-head">
          <div>
            <h2>Heatmap hoạt động</h2>
            <p>
              {heatmapQuery.data
                ? `${heatmapQuery.data.activeDays} ngày có phiên học hoàn thành · Tổng ${formatDuration(heatmapQuery.data.totalMinutes)}`
                : "Mỗi ô đại diện cho một ngày học tập"}
            </p>
          </div>
        </div>

        {heatmapQuery.isPending ? (
          <div className="dash-skeleton" role="status" aria-label="Đang tải heatmap" />
        ) : heatmapQuery.isError ? (
          <div className="rooms-empty" role="alert">
            <p>{heatmapQuery.error?.message ?? "Không tải được heatmap."}</p>
            <button type="button" className="rooms-button" onClick={() => heatmapQuery.refetch()}>
              Thử lại
            </button>
          </div>
        ) : heatmapQuery.data ? (
          <>
            <div className="dash-heatmap-scroll">
              <div className="dash-heatmap-wrap">
                <div
                  className="dash-heatmap-months"
                  style={{
                    gridTemplateColumns: `repeat(${heatmapCalendar.weeks.length}, 14px)`,
                  }}
                  aria-hidden="true"
                >
                  {heatmapCalendar.monthLabels.map((item) => (
                    <span
                      key={`${item.colIndex}-${item.label}`}
                      className="dash-heatmap-month"
                      style={{ gridColumnStart: item.colIndex + 1 }}
                    >
                      {item.label}
                    </span>
                  ))}
                </div>

                <div className="dash-heatmap-weekdays" aria-hidden="true">
                  <span className="dash-heatmap-weekday" />
                  <span className="dash-heatmap-weekday">Mon</span>
                  <span className="dash-heatmap-weekday" />
                  <span className="dash-heatmap-weekday">Wed</span>
                  <span className="dash-heatmap-weekday" />
                  <span className="dash-heatmap-weekday">Fri</span>
                  <span className="dash-heatmap-weekday" />
                </div>

                <div className="dash-heatmap-grid" role="grid" aria-label="Lưới hoạt động theo ngày">
                  {heatmapCalendar.weeks.flatMap((week, wIdx) =>
                    week.map((day, dIdx) =>
                      day ? (
                        <div
                          key={day.date}
                          className={`dash-heatmap-cell dash-heatmap-cell--${day.intensity}`}
                          title={`${day.date}: ${day.totalMinutes} phút (${day.completedSessions} phiên)`}
                          aria-label={`${day.date}: ${day.totalMinutes} phút`}
                        />
                      ) : (
                        <div
                          key={`pad-${wIdx}-${dIdx}`}
                          className="dash-heatmap-cell dash-heatmap-cell--pad"
                          aria-hidden="true"
                        />
                      ),
                    ),
                  )}
                </div>
              </div>
            </div>

            <div className="dash-heatmap-legend">
              <span>
                Từ {formatShortDate(heatmapQuery.data.from)} đến {formatShortDate(heatmapQuery.data.to)}
              </span>
              <div className="dash-legend-scale" aria-label="Thang mức độ tập trung">
                <span>Ít</span>
                {HEATMAP_LEGEND.map((item) => (
                  <span
                    key={item.level}
                    className={`dash-heatmap-cell dash-heatmap-cell--${item.level} dash-legend-cell`}
                    title={item.label}
                    aria-label={item.label}
                    data-tooltip={item.label}
                    tabIndex={0}
                  />
                ))}
                <span>Nhiều</span>
              </div>
            </div>
          </>
        ) : null}
      </section>

      {/* 4. Khu 2 cột: Phiên học gần đây & Huy hiệu */}
      <div className="dash-split">
        <section className="dash-panel" aria-label="Phiên học gần đây">
          <div className="dash-panel-head">
            <div>
              <h2>Phiên học gần đây</h2>
              <p>5 phiên mới nhất của bạn</p>
            </div>
            <Link className="dash-link-btn" to="/history">
              Xem tất cả
            </Link>
          </div>

          {recentQuery.isPending ? (
            <div className="dash-skeleton" role="status" aria-label="Đang tải phiên học gần đây" />
          ) : recentQuery.isError ? (
            <p className="dash-goal-error" role="alert">
              {recentQuery.error?.message ?? "Không tải được phiên học gần đây."}
            </p>
          ) : (recentQuery.data?.sessions.length ?? 0) === 0 ? (
            <div className="rooms-empty" style={{ marginTop: 0, padding: "32px 16px" }}>
              <p style={{ marginTop: 0 }}>Bạn chưa có phiên học nào. Hãy vào phòng học để bắt đầu!</p>
              <Link className="rooms-button" to="/rooms">
                Khám phá phòng học
              </Link>
            </div>
          ) : (
            <ul className="dash-recent-list">
              {recentQuery.data!.sessions.map((session) => (
                <li key={session.id} className="dash-recent-item">
                  <div className="dash-recent-main">
                    <Link to={`/rooms/${session.roomId}/preview`}>{session.roomName}</Link>
                    <span>
                      {formatSessionDate(session.startedAt, timeZone)} ·{" "}
                      {formatSessionTimeRange(session.startedAt, session.endedAt, timeZone)}
                    </span>
                  </div>
                  <div className="dash-recent-right">
                    <span>{formatDuration(session.durationMinutes)}</span>
                    <span className={`history-status history-status--${STATUS_META[session.status].tone}`}>
                      {STATUS_META[session.status].label}
                    </span>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section id="badges" className="dash-panel" aria-label="Huy hiệu đạt được">
          <div className="dash-panel-head">
            <div>
              <h2>Huy hiệu</h2>
              <p>
                Đã mở khóa {myBadges.data?.length ?? 0} / {badgesCatalog.data?.length ?? 0} huy hiệu
              </p>
            </div>
          </div>

          {badgesCatalog.isPending || myBadges.isPending ? (
            <div className="dash-skeleton" role="status" aria-label="Đang tải huy hiệu" />
          ) : badgesCatalog.isError ? (
            <p className="dash-goal-error" role="alert">
              {badgesCatalog.error?.message ?? "Không tải được danh sách huy hiệu."}
            </p>
          ) : (
            <div className="dash-badge-grid">
              {(badgesCatalog.data ?? []).map((badge) => {
                const unlockedAt = unlockedByCode.get(badge.code);
                const unlocked = Boolean(unlockedAt);
                return (
                  <article
                    key={badge.id}
                    className={`dash-badge-card${unlocked ? "" : " dash-badge-card--locked"}`}
                  >
                    <div className="dash-badge-icon">{renderBadgeIcon(badge.iconKey)}</div>
                    <div className="dash-badge-info">
                      <strong>{badge.name}</strong>
                      <p>
                        {unlocked
                          ? `Đạt ngày ${formatSessionDate(unlockedAt!, timeZone)}`
                          : badge.description ?? "Chưa mở khóa"}
                      </p>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
