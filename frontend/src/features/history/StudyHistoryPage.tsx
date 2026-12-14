import { useId, useMemo } from "react";
import { Link, useSearchParams } from "react-router";
import { useQuery } from "@tanstack/react-query";
import { roomsQuery } from "../rooms/roomQueries";
import {
  DEFAULT_HISTORY_PAGE_SIZE,
  STATUS_META,
  STUDY_STATUS_FILTERS,
  formatDuration,
  formatSessionDate,
  formatSessionTimeRange,
  getBrowserTimeZone,
  getDatePresetRange,
  isIsoDate,
  isStudyStatusFilter,
  isUuid,
  type StudyStatusFilter,
} from "./history";
import { studyHistoryQuery } from "./historyQueries";
import "./history.css";

function parsePageParam(value: string | null): number {
  if (!value) return 0;
  const parsed = Number.parseInt(value, 10);
  return Number.isInteger(parsed) && parsed >= 0 ? parsed : 0;
}

export function StudyHistoryPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const fromId = useId();
  const toId = useId();
  const roomSelectId = useId();

  const timeZone = useMemo(() => getBrowserTimeZone(), []);
  const rawFrom = searchParams.get("from") ?? "";
  const rawTo = searchParams.get("to") ?? "";
  const rawRoomId = searchParams.get("roomId") ?? "";
  const rawStatus = searchParams.get("status");

  const from = isIsoDate(rawFrom) ? rawFrom : "";
  const to = isIsoDate(rawTo) ? rawTo : "";
  const roomId = isUuid(rawRoomId) ? rawRoomId : "";
  const status: StudyStatusFilter = isStudyStatusFilter(rawStatus) ? rawStatus : "ALL";
  const page = parsePageParam(searchParams.get("page"));

  const dateRangeInvalid = Boolean(from && to && from > to);
  const hasActiveFilters = Boolean(from || to || roomId || status !== "ALL");

  const preset7 = useMemo(() => getDatePresetRange(7), []);
  const preset30 = useMemo(() => getDatePresetRange(30), []);
  const activePreset =
    !from && !to
      ? "all"
      : from === preset7.from && to === preset7.to
        ? "7d"
        : from === preset30.from && to === preset30.to
          ? "30d"
          : "custom";

  const roomsResult = useQuery(roomsQuery());
  const historyResult = useQuery({
    ...studyHistoryQuery({
      from,
      to,
      roomId,
      status,
      tz: timeZone,
      page,
      size: DEFAULT_HISTORY_PAGE_SIZE,
    }),
    enabled: !dateRangeInvalid,
  });

  function updateFilters(patch: {
    from?: string;
    to?: string;
    roomId?: string;
    status?: StudyStatusFilter;
    page?: number;
  }) {
    const next = new URLSearchParams(searchParams);
    const apply = (key: string, val: string) => {
      if (val) next.set(key, val);
      else next.delete(key);
    };

    if (patch.from !== undefined) apply("from", patch.from);
    if (patch.to !== undefined) apply("to", patch.to);
    if (patch.roomId !== undefined) apply("roomId", patch.roomId);
    if (patch.status !== undefined) {
      if (patch.status === "ALL") next.delete("status");
      else next.set("status", patch.status);
    }

    if (patch.page !== undefined) {
      if (patch.page > 0) next.set("page", String(patch.page));
      else next.delete("page");
    } else {
      // Đổi bộ lọc thì quay về trang đầu để tránh trang trống
      next.delete("page");
    }

    setSearchParams(next);
  }

  function clearAllFilters() {
    setSearchParams(new URLSearchParams());
  }

  const data = historyResult.data;
  const sessions = data?.sessions ?? [];
  const totalElements = data?.totalElements ?? 0;
  const totalPages = data?.totalPages ?? 0;
  const currentPage = data?.page ?? page;

  return (
    <main id="room-main" className="rooms-container">
      <div className="rooms-intro">
        <div>
          <h1>Lịch sử học tập</h1>
          <p>
            Theo dõi các phiên Pomodoro bạn đã tham gia theo ngày, phòng học và trạng thái hoàn thành.
          </p>
        </div>
      </div>

      <section className="history-panel" aria-label="Bộ lọc lịch sử học">
        <div className="history-controls">
          <div className="history-field">
            <label htmlFor={fromId}>Từ ngày</label>
            <input
              id={fromId}
              type="date"
              value={from}
              onChange={(event) => updateFilters({ from: event.target.value })}
            />
          </div>

          <div className="history-field">
            <label htmlFor={toId}>Đến ngày</label>
            <input
              id={toId}
              type="date"
              value={to}
              onChange={(event) => updateFilters({ to: event.target.value })}
            />
          </div>

          <div className="history-field">
            <label htmlFor={roomSelectId}>Phòng học</label>
            <select
              id={roomSelectId}
              value={roomId}
              onChange={(event) => updateFilters({ roomId: event.target.value })}
            >
              <option value="">Tất cả phòng</option>
              {(roomsResult.data ?? []).map((room) => (
                <option key={room.id} value={room.id}>
                  {room.name} ({room.theme})
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            className="history-reset"
            disabled={!hasActiveFilters}
            onClick={clearAllFilters}
          >
            Xóa bộ lọc
          </button>
        </div>

        <div className="history-presets">
          <div className="history-preset-group" role="group" aria-label="Khoảng thời gian nhanh">
            <button
              type="button"
              className={`history-chip-btn${activePreset === "all" ? " is-active" : ""}`}
              aria-pressed={activePreset === "all"}
              onClick={() => updateFilters({ from: "", to: "" })}
            >
              Tất cả thời gian
            </button>
            <button
              type="button"
              className={`history-chip-btn${activePreset === "7d" ? " is-active" : ""}`}
              aria-pressed={activePreset === "7d"}
              onClick={() => updateFilters({ from: preset7.from, to: preset7.to })}
            >
              7 ngày qua
            </button>
            <button
              type="button"
              className={`history-chip-btn${activePreset === "30d" ? " is-active" : ""}`}
              aria-pressed={activePreset === "30d"}
              onClick={() => updateFilters({ from: preset30.from, to: preset30.to })}
            >
              30 ngày qua
            </button>
          </div>

          <div className="history-preset-group" role="group" aria-label="Lọc theo trạng thái">
            {STUDY_STATUS_FILTERS.map((item) => (
              <button
                key={item}
                type="button"
                className={`history-chip-btn${status === item ? " is-active" : ""}`}
                aria-pressed={status === item}
                onClick={() => updateFilters({ status: item })}
              >
                {STATUS_META[item].label}
              </button>
            ))}
          </div>
        </div>

        {dateRangeInvalid && (
          <p className="history-validation" role="alert">
            Ngày bắt đầu phải nhỏ hơn hoặc bằng ngày kết thúc. Vui lòng chọn lại khoảng ngày hợp lệ.
          </p>
        )}
      </section>

      <div className="rooms-result-info">
        <span>
          {dateRangeInvalid
            ? "Khoảng ngày không hợp lệ"
            : historyResult.isPending
              ? "Đang tải lịch sử phiên học..."
              : `Tìm thấy ${totalElements} phiên học`}
        </span>
        <span>Múi giờ: {timeZone}</span>
      </div>

      {dateRangeInvalid ? null : historyResult.isPending ? (
        <div className="history-list" role="status" aria-label="Đang tải danh sách phiên học">
          <div className="history-skeleton" />
          <div className="history-skeleton" />
          <div className="history-skeleton" />
          <div className="history-skeleton" />
        </div>
      ) : historyResult.isError ? (
        <section className="rooms-empty" role="alert">
          <h2>Không tải được lịch sử học</h2>
          <p>{historyResult.error?.message ?? "Đã có lỗi xảy ra. Vui lòng thử lại."}</p>
          <button type="button" className="rooms-button" onClick={() => historyResult.refetch()}>
            Thử lại
          </button>
        </section>
      ) : sessions.length === 0 ? (
        <section className="rooms-empty">
          <h2>{hasActiveFilters ? "Không có phiên học phù hợp" : "Chưa có phiên học nào"}</h2>
          <p>
            {hasActiveFilters
              ? "Thử thay đổi khoảng ngày, phòng học hoặc trạng thái để xem thêm kết quả."
              : "Hãy chọn một phòng học yêu thích và hoàn thành phiên Pomodoro đầu tiên của bạn."}
          </p>
          {hasActiveFilters ? (
            <button type="button" className="rooms-button" onClick={clearAllFilters}>
              Xóa bộ lọc
            </button>
          ) : (
            <Link className="rooms-button" to="/rooms">
              Khám phá phòng học
            </Link>
          )}
        </section>
      ) : (
        <>
          <ul className="history-list" aria-label="Danh sách phiên học">
            {sessions.map((session) => {
              const statusInfo = STATUS_META[session.status];
              return (
                <li key={session.id} className="history-row">
                  <div className="history-room">
                    <Link className="history-room-link" to={`/rooms/${session.roomId}/preview`}>
                      {session.roomName}
                    </Link>
                    {session.roomTheme && <span className="history-theme">{session.roomTheme}</span>}
                  </div>

                  <div className="history-time">
                    <strong>{formatSessionDate(session.startedAt, timeZone)}</strong>
                    <span>{formatSessionTimeRange(session.startedAt, session.endedAt, timeZone)}</span>
                  </div>

                  <div className="history-metric">
                    <strong>{formatDuration(session.durationMinutes)}</strong>
                    <span>Thời lượng</span>
                  </div>

                  <span className="history-xp">
                    {session.xpEarned > 0 ? `+${session.xpEarned} XP` : "0 XP"}
                  </span>

                  <span className={`history-status history-status--${statusInfo.tone}`}>
                    {statusInfo.label}
                  </span>
                </li>
              );
            })}
          </ul>

          {totalPages > 1 && (
            <nav className="history-pagination" aria-label="Phân trang lịch sử học">
              <span className="history-pagination-info">
                Trang {currentPage + 1} / {totalPages} ({totalElements} phiên)
              </span>
              <div className="history-pagination-actions">
                <button
                  type="button"
                  className="history-page-btn"
                  disabled={currentPage <= 0 || historyResult.isFetching}
                  onClick={() => updateFilters({ page: currentPage - 1 })}
                >
                  Trang trước
                </button>
                <button
                  type="button"
                  className="history-page-btn"
                  disabled={currentPage + 1 >= totalPages || historyResult.isFetching}
                  onClick={() => updateFilters({ page: currentPage + 1 })}
                >
                  Trang sau
                </button>
              </div>
            </nav>
          )}
        </>
      )}
    </main>
  );
}
