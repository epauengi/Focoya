import { useState } from "react";
import { Link } from "react-router";
import { useQuery } from "@tanstack/react-query";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { RefreshCw } from "lucide-react";
import { adminFormat, adminOverviewQuery } from "./adminQueries";
import { AdminStatusPill } from "./components/AdminControls";

export function AdminOverviewPage() {
  const [days, setDays] = useState<7 | 14 | 30>(7);
  const { data, isLoading, isError, refetch, isFetching } = useQuery(adminOverviewQuery(days));

  const chartData = (data?.dailySeries ?? []).map((p) => ({
    label: adminFormat.shortDate(p.date),
    studyMinutes: p.studyMinutes,
    newUsers: p.newUsers,
    completedSessions: p.completedSessions,
  }));

  return (
    <>
      <header className="admin-page-head">
        <div>
          <h1 className="admin-page-title">Tổng quan vận hành</h1>
          <p className="admin-page-desc">
            Theo dõi nhịp học trực tiếp trong RAM cùng số liệu tích lũy và các mục cần kiểm duyệt.
          </p>
        </div>
        <div className="admin-head-actions">
          <div className="admin-tabs" role="tablist" aria-label="Khoảng thời gian">
            {([7, 14, 30] as const).map((d) => (
              <button
                key={d}
                type="button"
                role="tab"
                className="admin-tab"
                aria-selected={days === d}
                onClick={() => setDays(d)}
              >
                {d} ngày
              </button>
            ))}
          </div>
          <button type="button" className="admin-btn" onClick={() => { void refetch(); }} disabled={isFetching}>
            <RefreshCw size={15} aria-hidden="true" />
            <span>Làm mới</span>
          </button>
        </div>
      </header>

      {isError && (
        <div className="admin-panel admin-panel-pad" role="alert">
          <p className="admin-inline-error">Không tải được dữ liệu tổng quan. Vui lòng thử lại.</p>
        </div>
      )}

      {/* Live Operations Ledger Strip */}
      <section className="admin-ledger-strip" aria-label="Nhịp vận hành trực tiếp">
        <div className="admin-ledger-cell">
          <span className="admin-ledger-label">
            <span className="admin-live-dot" aria-hidden="true" />
            Đang học trực tiếp
          </span>
          <strong className="admin-ledger-value">{adminFormat.number(data?.live.onlineStudyUsers)}</strong>
          <span className="admin-ledger-sub">
            {adminFormat.number(data?.live.activeStudyRoomsWithMembers)} phòng đang có thành viên
          </span>
        </div>

        <div className="admin-ledger-cell">
          <span className="admin-ledger-label">Bàn giải trí đang mở</span>
          <strong className="admin-ledger-value">
            {adminFormat.number((data?.live.liveGameRooms ?? 0) + (data?.live.liveCaroRooms ?? 0))}
          </strong>
          <span className="admin-ledger-sub">
            {adminFormat.number(data?.live.liveGameParticipants)} người đang tham gia
          </span>
        </div>

        <div className="admin-ledger-cell">
          <span className="admin-ledger-label">Tổng người dùng</span>
          <strong className="admin-ledger-value">{adminFormat.number(data?.totalUsers)}</strong>
          <span className="admin-ledger-sub">
            +{adminFormat.number(data?.newUsersInRange)} trong {days} ngày gần nhất
          </span>
        </div>

        <Link
          to="/admin/wishes?status=rejected"
          className={`admin-ledger-cell${(data?.alerts.rejectedWishesCount ?? 0) > 0 ? " admin-ledger-cell--alert" : ""}`}
        >
          <span className="admin-ledger-label">Điều ước chờ xem xét</span>
          <strong className="admin-ledger-value">{adminFormat.number(data?.alerts.rejectedWishesCount)}</strong>
          <span className="admin-ledger-sub">
            Mở Cây điều ước để duyệt lại hoặc xóa
          </span>
        </Link>
      </section>

      <div className="admin-overview-grid">
        <section className="admin-panel admin-panel-pad">
          <div className="admin-row" style={{ justifyContent: "space-between", marginBottom: 14 }}>
            <div>
              <h2 className="admin-section-title" style={{ fontSize: 16 }}>
                Thời lượng tập trung theo ngày
              </h2>
              <p className="admin-inline-note">
                Tổng tích lũy toàn hệ thống: {adminFormat.hours(data?.totalFocusMinutes ?? 0)} ({adminFormat.number(data?.completedSessions)} phiên hoàn thành)
              </p>
            </div>
          </div>
          {isLoading ? (
            <p className="admin-inline-note">Đang tải biểu đồ...</p>
          ) : (
            <div style={{ width: "100%", height: 280 }}>
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={chartData} margin={{ top: 10, right: 12, left: 0, bottom: 0 }}>
                  <defs>
                    <linearGradient id="adminStudyFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#1d4ed8" stopOpacity={0.2} />
                      <stop offset="95%" stopColor="#1d4ed8" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e7ecf4" vertical={false} />
                  <XAxis dataKey="label" tick={{ fill: "#52627a", fontSize: 12 }} axisLine={{ stroke: "#dce3ee" }} tickLine={false} />
                  <YAxis tick={{ fill: "#52627a", fontSize: 12 }} axisLine={false} tickLine={false} width={44} />
                  <Tooltip
                    formatter={(val: unknown, name: unknown) => [
                      `${adminFormat.number(Number(val ?? 0))}${name === "studyMinutes" ? " phút" : ""}`,
                      name === "studyMinutes" ? "Phút tập trung" : name === "newUsers" ? "Người dùng mới" : "Phiên hoàn thành",
                    ]}
                    contentStyle={{
                      borderRadius: 8,
                      border: "1px solid #dce3ee",
                      fontSize: 13,
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey="studyMinutes"
                    stroke="#1d4ed8"
                    strokeWidth={2}
                    fill="url(#adminStudyFill)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}
        </section>

        <section className="admin-panel">
          <div className="admin-toolbar">
            <h2 className="admin-section-title" style={{ fontSize: 16 }}>
              Hàng đợi cần xử lý
            </h2>
          </div>
          <div className="admin-queue-list">
            <Link to="/admin/wishes?status=rejected" className="admin-queue-item">
              <div>
                <span className="admin-cell-primary">Điều ước bị bộ lọc giữ lại</span>
                <span className="admin-cell-sub">Kiểm tra thẻ bị lọc nhầm hoặc xóa spam</span>
              </div>
              <AdminStatusPill tone={(data?.alerts.rejectedWishesCount ?? 0) > 0 ? "warn" : "ok"}>
                {adminFormat.number(data?.alerts.rejectedWishesCount)}
              </AdminStatusPill>
            </Link>

            <Link to="/admin/gamification?tab=sessions&flagged=true" className="admin-queue-item">
              <div>
                <span className="admin-cell-primary">Phiên học chạm trần 60 phút</span>
                <span className="admin-cell-sub">Ghi nhận trong 7 ngày gần nhất</span>
              </div>
              <AdminStatusPill tone={(data?.alerts.flaggedSessionsLast7Days ?? 0) > 0 ? "warn" : "neutral"}>
                {adminFormat.number(data?.alerts.flaggedSessionsLast7Days)}
              </AdminStatusPill>
            </Link>

            <Link to="/admin/users?status=SUSPENDED" className="admin-queue-item">
              <div>
                <span className="admin-cell-primary">Tài khoản đang bị khóa</span>
                <span className="admin-cell-sub">Quản lý thời hạn và lý do mở khóa</span>
              </div>
              <AdminStatusPill tone={(data?.alerts.suspendedUsersCount ?? 0) > 0 ? "danger" : "neutral"}>
                {adminFormat.number(data?.alerts.suspendedUsersCount)}
              </AdminStatusPill>
            </Link>

            <Link to="/admin/rooms" className="admin-queue-item">
              <div>
                <span className="admin-cell-primary">Phòng học đang hoạt động</span>
                <span className="admin-cell-sub">
                  {adminFormat.number(data?.activePublicRooms)} công khai, {adminFormat.number(data?.activePrivateRooms)} riêng tư
                </span>
              </div>
              <AdminStatusPill tone="accent">
                {adminFormat.number((data?.activePublicRooms ?? 0) + (data?.activePrivateRooms ?? 0))}
              </AdminStatusPill>
            </Link>

            <Link to="/admin/games" className="admin-queue-item">
              <div>
                <span className="admin-cell-primary">Bàn chơi Mini-games trực tiếp</span>
                <span className="admin-cell-sub">Giám sát hoặc bật bảo trì từng trò chơi</span>
              </div>
              <AdminStatusPill tone="neutral">
                {adminFormat.number((data?.live.liveGameRooms ?? 0) + (data?.live.liveCaroRooms ?? 0))}
              </AdminStatusPill>
            </Link>
          </div>
        </section>
      </div>
    </>
  );
}
