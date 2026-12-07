import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link, useSearchParams } from "react-router";
import { motion } from "motion/react";
import { ArrowUpRight, Compass, Search, Users } from "lucide-react";
import { THEMES, type Room, type RoomTheme } from "./rooms";
import { roomsQuery } from "./roomQueries";
import { RoomQueryState } from "./RoomQueryState";

const THEME_LABELS: Record<RoomTheme, string> = {
  "All Rooms": "Tất cả",
  Study: "Học tập",
  "Café": "Quán cà phê",
  Nature: "Thiên nhiên",
  Gaming: "Giải trí",
  Chill: "Thư giãn",
};

function RoomCard({ room, index }: { room: Room; index: number }) {
  const description = room.description.trim();
  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3, delay: Math.min(index, 5) * 0.04, ease: [0.22, 1, 0.36, 1] }}
    >
      <Link className="rooms-card" to={`/rooms/${room.id}/preview`}>
        <div className="rooms-thumb">
          <img src={room.image} alt={`Không gian ${room.name}`} width="640" height="400" loading="lazy" />
          <span className="rooms-tag">{room.theme}</span>
          <span className="rooms-card-enter" aria-hidden="true">
            <span>Xem trước</span>
            <ArrowUpRight size={13} strokeWidth={2.2} />
          </span>
        </div>
        <div className="rooms-card-body">
          <div className="rooms-card-meta">
            <h2>{room.name}</h2>
            <span className="rooms-online">
              <Users size={12} strokeWidth={2.2} aria-hidden="true" />
              <span>{room.maxSlots} chỗ</span>
            </span>
          </div>
          {description && <p className="rooms-card-desc">{description}</p>}
        </div>
      </Link>
    </motion.div>
  );
}

function RoomsSkeletonGrid() {
  return (
    <div className="rooms-grid" aria-busy="true" aria-label="Đang tải danh sách phòng học">
      {Array.from({ length: 6 }, (_, idx) => (
        <div key={idx} className="rooms-card rooms-card--skeleton" aria-hidden="true">
          <div className="rooms-skeleton-box rooms-skeleton-thumb" />
          <div className="rooms-skeleton-box rooms-skeleton-line" />
          <div className="rooms-skeleton-box rooms-skeleton-line rooms-skeleton-line--short" />
        </div>
      ))}
    </div>
  );
}

export function ExplorePage() {
  const [params, setParams] = useSearchParams();
  const themeParam = params.get("theme");
  const theme: RoomTheme = THEMES.find((item) => item === themeParam) || "All Rooms";
  const query = params.get("q") || "";
  const [input, setInput] = useState(query);
  useEffect(() => { setInput(query); }, [query]);
  useEffect(() => {
    if (input === query) return;
    const timer = window.setTimeout(() => {
      setParams((previous) => {
        const next = new URLSearchParams(previous);
        if (input) next.set("q", input);
        else next.delete("q");
        return next;
      }, { replace: true });
    }, 300);
    return () => window.clearTimeout(timer);
  }, [input, query, setParams]);
  const result = useQuery(roomsQuery(theme, query));
  const rooms = result.data ?? [];
  const updating = input !== query || result.isFetching;

  function updateFilter(key: string, value: string) {
    setParams((previous) => {
      const next = new URLSearchParams(previous);
      if (value && value !== "All Rooms") next.set(key, value);
      else next.delete(key);
      return next;
    }, { replace: true });
  }

  return (
    <main className="rooms-container" id="room-main" tabIndex={-1}>
      <section className="rooms-intro" aria-labelledby="explore-title">
        <div>
          <h1 id="explore-title" className="rooms-display-title">Khám phá phòng học</h1>
          <p>Chọn một không gian yên tĩnh và bắt đầu học cùng mọi người.</p>
        </div>
        <label className="rooms-search">
          <span className="rooms-sr-only">Tìm kiếm phòng học</span>
          <Search size={18} strokeWidth={1.9} aria-hidden="true" />
          <input
            type="search"
            maxLength={100}
            value={input}
            placeholder="Tìm kiếm phòng học…"
            onChange={(event) => setInput(event.target.value)}
          />
        </label>
      </section>

      <div className="rooms-filters" aria-label="Lọc theo chủ đề">
        {THEMES.map((item) => {
          const active = theme === item;
          return (
            <button
              key={item}
              className={`rooms-filter-btn${active ? " is-active" : ""}`}
              aria-pressed={active}
              onClick={() => updateFilter("theme", item)}
            >
              {active && (
                <motion.span
                  layoutId="explore-theme-pill"
                  className="rooms-filter-pill"
                  transition={{ type: "spring", stiffness: 420, damping: 32 }}
                />
              )}
              <span className="rooms-filter-label">{THEME_LABELS[item]}</span>
            </button>
          );
        })}
      </div>

      <div className="rooms-result-info">
        <p aria-live="polite">
          {updating ? "Đang tải phòng…" : result.isError ? "Không tải được danh sách phòng" : `${rooms.length} không gian học tập`}
        </p>
      </div>

      {result.isPending ? (
        <RoomsSkeletonGrid />
      ) : result.isError ? (
        <RoomQueryState pending={false} error={result.error} retry={() => { void result.refetch(); }} />
      ) : rooms.length ? (
        <div className="rooms-grid" aria-busy={updating}>
          {rooms.map((room, index) => <RoomCard room={room} index={index} key={room.id} />)}
        </div>
      ) : (
        <section className="rooms-empty" aria-labelledby="rooms-empty-title">
          <div className="rooms-empty-badge" aria-hidden="true">
            <Compass size={26} strokeWidth={1.75} />
          </div>
          <h2 id="rooms-empty-title">Chưa tìm thấy phòng phù hợp</h2>
          <p>Thử từ khóa hoặc chủ đề khác.</p>
          <button className="rooms-button" onClick={() => setParams({})}>Xem tất cả phòng</button>
        </section>
      )}
    </main>
  );
}
