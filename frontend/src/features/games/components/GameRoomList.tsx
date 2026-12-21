import { useState } from 'react';
import { useNavigate } from 'react-router';
import { Clock, Eye, Hash, RefreshCw, Users, Zap } from 'lucide-react';
import { motion } from 'motion/react';
import { ProfileAvatar } from '../../profile/ProfileAvatar';
import { STATIC_GAME_CATALOG } from '../engine/gameCatalog';
import { gameApiErrorMessage } from '../engine/gameApi';
import { slotsForMaxPlayers, type GameRoomStatus, type GameRoomSummary, type GameSeatInfo } from '../engine/gameTypes';

type StatusFilter = 'ALL' | 'WAITING' | 'PLAYING';

const STATUS_BADGE: Record<GameRoomStatus, string> = {
  WAITING: 'Đang chờ',
  PLAYING: 'Đang chơi',
  FINISHED: 'Vừa xong',
};

export function GameRoomList({
  rooms,
  isPending,
  isFetching,
  isError,
  error,
  showGameBadge = true,
  emptyMessage = 'Hãy tạo bàn mới ở khung phía trên để mời mọi người cùng chơi.',
  onRefresh,
}: {
  rooms: GameRoomSummary[];
  isPending: boolean;
  isFetching: boolean;
  isError: boolean;
  error: unknown;
  showGameBadge?: boolean;
  emptyMessage?: string;
  onRefresh: () => void;
}) {
  const navigate = useNavigate();
  const [filter, setFilter] = useState<StatusFilter>('ALL');

  const filteredRooms = rooms.filter((room) => (filter === 'ALL' ? true : room.status === filter));

  function renderSeatChip(seat: GameSeatInfo | null, badge: string, slotClass: 'X' | 'O' | 'P3' | 'P4' | 'P5' | 'P6') {
    if (!seat) {
      return (
        <span className="games-seat-chip games-seat-chip--empty">
          <b className={`games-mark games-mark--${slotClass}`}>{badge}</b>
          <span>Trống</span>
        </span>
      );
    }
    return (
      <span className="games-seat-chip">
        <b className={`games-mark games-mark--${slotClass}`}>{badge}</b>
        <ProfileAvatar className="games-chip-avatar" avatarKey={seat.avatarKey} displayName={seat.displayName} />
        <span className="games-chip-name">{seat.displayName}</span>
        {seat.bot && <em className="games-chip-bot">BOT</em>}
      </span>
    );
  }

  return (
    <section className="games-list-section" aria-labelledby="open-tables-heading">
      <div className="games-list-head">
        <div>
          <h2 id="open-tables-heading">Bàn công khai đang mở</h2>
          <p>{filteredRooms.length} bàn khả dụng</p>
        </div>

        <div className="games-list-controls">
          <div className="rooms-filters" role="group" aria-label="Lọc trạng thái bàn">
            {([
              ['ALL', 'Tất cả'],
              ['WAITING', 'Đang chờ'],
              ['PLAYING', 'Đang chơi'],
            ] as const).map(([key, label]) => (
              <button
                key={key}
                type="button"
                className={`rooms-filter-btn${filter === key ? ' is-active' : ''}`}
                aria-pressed={filter === key}
                onClick={() => setFilter(key)}
              >
                {filter === key && (
                  <motion.span
                    layoutId="games-room-filter-pill"
                    className="rooms-filter-pill"
                    transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                    aria-hidden="true"
                  />
                )}
                <span className="rooms-filter-label">{label}</span>
              </button>
            ))}
          </div>

          <button
            type="button"
            className="games-refresh-btn"
            onClick={onRefresh}
            disabled={isFetching}
            aria-label="Làm mới danh sách bàn"
          >
            <RefreshCw size={16} className={isFetching ? 'is-spinning' : ''} aria-hidden="true" />
            <span>Làm mới</span>
          </button>
        </div>
      </div>

      {isPending ? (
        <div className="games-table-empty">Đang tải danh sách bàn...</div>
      ) : isError ? (
        <div className="games-table-empty" role="alert">
          <p>{gameApiErrorMessage(error, 'Không tải được danh sách bàn.')}</p>
          <button type="button" className="rooms-button" onClick={onRefresh}>
            Thử lại
          </button>
        </div>
      ) : filteredRooms.length === 0 ? (
        <div className="games-table-empty">
          <h3>Chưa có bàn công khai nào phù hợp</h3>
          <p>{emptyMessage}</p>
        </div>
      ) : (
        <ul className="games-table-list">
          {filteredRooms.map((room) => {
            const meta = STATIC_GAME_CATALOG[room.gameType];
            const roomSlots = slotsForMaxPlayers(room.maxPlayers);
            const occupiedCount = roomSlots.filter((s) => Boolean(room.seats[s])).length;
            const hasOpenSeat = room.status === 'WAITING' && occupiedCount < roomSlots.length;
            const isMulti = room.maxPlayers > 2;
            return (
              <li key={room.id} className="games-table-row">
                <div className="games-table-main">
                  <div className="games-table-title">
                    <h3>{room.name}</h3>
                    {showGameBadge && (
                      <span className="games-type-pill">{meta.name}</span>
                    )}
                    <span className={`games-status-pill games-status-pill--${room.status.toLowerCase()}`}>
                      {STATUS_BADGE[room.status]}
                    </span>
                  </div>
                  <p className="games-table-meta">
                    <span className="games-table-meta-item">
                      {room.mode === 'SIMULTANEOUS' ? <Zap size={13} aria-hidden="true" /> : <Users size={13} aria-hidden="true" />}
                      {isMulti ? `${occupiedCount}/${room.maxPlayers} người` : (room.mode === 'SIMULTANEOUS' ? 'Đồng thời' : 'Theo lượt')}
                    </span>
                    <span className="games-table-meta-item">
                      <Clock size={13} aria-hidden="true" />
                      {room.turnSeconds}s
                    </span>
                    {room.inviteCode && (
                      <span className="games-table-meta-item">
                        <Hash size={13} aria-hidden="true" />
                        {room.inviteCode}
                      </span>
                    )}
                  </p>
                </div>

                <div className="games-table-players">
                  {isMulti ? (
                    roomSlots.map((slot) => {
                      const cls = slot === 'P1' ? 'X' : slot === 'P2' ? 'O' : slot;
                      return (
                        <span key={slot}>
                          {renderSeatChip(room.seats[slot], slot, cls)}
                        </span>
                      );
                    })
                  ) : (
                    <>
                      {renderSeatChip(room.player1, meta.p1Badge, 'X')}
                      <span className="games-vs" aria-hidden="true">vs</span>
                      {renderSeatChip(room.player2, meta.p2Badge, 'O')}
                    </>
                  )}
                  {room.spectatorCount > 0 && (
                    <span className="games-spec-badge" title="Số khán giả đang xem">
                      <Eye size={14} aria-hidden="true" />
                      {room.spectatorCount}
                    </span>
                  )}
                </div>

                <div className="games-table-action">
                  <button
                    type="button"
                    className="rooms-button"
                    onClick={() => navigate(`/games/${room.gameType}/${room.id}`)}
                  >
                    {hasOpenSeat ? 'Vào chơi' : 'Xem ván'}
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
