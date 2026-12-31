import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link, useSearchParams } from "react-router";
import { ArrowRight, Compass, Search } from "lucide-react";
import { THEMES, type Room, type RoomTheme } from "./rooms";
import { roomsQuery } from "./roomQueries";
import { RoomQueryState } from "./RoomQueryState";
import { RoomThumbnail } from "./RoomThumbnail";
import { resolveRoomScene } from "./roomScene";

const THEME_LABELS: Record<RoomTheme, string> = {
  "All Rooms": "Tất cả",
  Study: "Học tập",
  "Café": "Quán cà phê",
  Nature: "Thiên nhiên",
  Gaming: "Giải trí",
  Chill: "Thư giãn",
};

function translateTheme(theme: string): string {
  return THEME_LABELS[theme as RoomTheme] ?? theme;
}

function formatRoomOccupancy(room: Room): string {
  return `${room.online}/${room.maxSlots} người`;
}

function ExploreArtwork({ room, featured = false }: { room: Room; featured?: boolean }) {
  const { image, fallback } = resolveRoomScene(room, "");
  const [failed, setFailed] = useState<string[]>([]);
  const src = [image, fallback, "/room-assets/bg.png"].find((url) => !failed.includes(url));
  if (!src) return null;
  const props = {
    src,
    alt: "",
    onError: () => setFailed((previous) => [...previous, src]),
  };
  return featured
    ? <img {...props} width="1280" height="560" decoding="async" fetchPriority="high" />
    : <RoomThumbnail {...props} width="640" height="360" />;
}

function FeaturedRoomCard({ room }: { room: Room }) {
  const description = room.description.trim();
  const themeLabel = translateTheme(room.theme);
  return (
    <Link className="rooms-featured" to={`/rooms/${room.id}/preview`}>
      <ExploreArtwork room={room} featured />
      <div className="rooms-featured-scrim" aria-hidden="true" />
      <div className="rooms-featured-content">
        <div className="rooms-featured-text">
          <h2>{room.name}</h2>
          <p className="rooms-featured-meta">
            <span>{themeLabel}</span>
            <span className="rooms-meta-sep" aria-hidden="true">/</span>
            <span className="rooms-occupancy-text" data-live={room.online > 0 || undefined}>
              {room.online > 0 && <i aria-hidden="true" />}
              {formatRoomOccupancy(room)}
            </span>
          </p>
          {description && <p className="rooms-featured-desc">{description}</p>}
        </div>
        <span className="rooms-featured-cta" aria-hidden="true">
          <span>Mở không gian</span>
          <ArrowRight size={15} strokeWidth={2.2} />
        </span>
      </div>
    </Link>
  );
}

function RoomCard({ room }: { room: Room }) {
  const description = room.description.trim();
  const themeLabel = translateTheme(room.theme);
  return (
    <Link className="rooms-card" to={`/rooms/${room.id}/preview`}>
      <div className="rooms-thumb">
        <ExploreArtwork room={room} />
      </div>
      <div className="rooms-card-body">
        <h2>{room.name}</h2>
        <div className="rooms-card-meta">
          <span className="rooms-card-theme">{themeLabel}</span>
          <span className="rooms-online" data-live={room.online > 0 || undefined}>
            {room.online > 0 && <i aria-hidden="true" />}
            <span>{formatRoomOccupancy(room)}</span>
          </span>
        </div>
        {description && <p className="rooms-card-desc">{description}</p>}
      </div>
    </Link>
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
  const showFeatured = theme === "All Rooms" && !query.trim() && rooms.length > 1;
  const featuredRoom = showFeatured ? rooms[0] : null;
  const gridRooms = showFeatured ? rooms.slice(1) : rooms;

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
          <p>Chọn một khung cửa sổ yên tĩnh và bắt đầu phiên tập trung cùng mọi người.</p>
        </div>
        <label className="rooms-search">
          <span className="rooms-sr-only">Tìm kiếm phòng học</span>
          <Search size={17} strokeWidth={1.9} aria-hidden="true" />
          <input
            type="search"
            maxLength={100}
            value={input}
            placeholder="Tìm kiếm phòng học…"
            onChange={(event) => setInput(event.target.value)}
          />
        </label>
      </section>

      <div className="rooms-toolbar">
        <div className="rooms-filters" role="group" aria-label="Lọc theo chủ đề">
          {THEMES.map((item) => {
            const active = theme === item;
            return (
              <button
                key={item}
                type="button"
                className={`rooms-filter-btn${active ? " is-active" : ""}`}
                aria-pressed={active}
                onClick={() => updateFilter("theme", item)}
              >
                <span className="rooms-filter-label">{THEME_LABELS[item]}</span>
              </button>
            );
          })}
        </div>
        <p className="rooms-result-count" aria-live="polite">
          {updating ? "Đang tải phòng…" : result.isError ? "Không tải được danh sách phòng" : `${rooms.length} không gian học tập`}
        </p>
      </div>

      {result.isPending ? (
        <RoomsSkeletonGrid />
      ) : result.isError ? (
        <RoomQueryState pending={false} error={result.error} retry={() => { void result.refetch(); }} />
      ) : rooms.length ? (
        <div className="rooms-gallery" aria-busy={updating}>
          {featuredRoom && <FeaturedRoomCard room={featuredRoom} />}
          <div className="rooms-grid">
            {gridRooms.map((room) => <RoomCard room={room} key={room.id} />)}
          </div>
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
