import { useId, useState, useSyncExternalStore } from 'react';
import { useNavigate } from 'react-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Eye, Grid3X3, Lock, Plus, RefreshCw, ShieldCheck, Timer, Users } from 'lucide-react';
import { getSession, getSessionGeneration, subscribeSession } from '../../auth/session';
import { ProfileAvatar } from '../profile/ProfileAvatar';
import { grantCaroAccess } from './caroAccess';
import { caroApiErrorMessage, createCaroRoom, joinCaroByCode } from './caroApi';
import { caroKeys, caroRoomsQuery } from './caroQueries';
import {
  RULE_LABELS,
  TURN_OPTIONS,
  type CaroGameStatus,
  type CaroRoomSummary,
  type CaroRule,
  type CaroVisibility,
} from './caroTypes';
import './games.css';

type StatusFilter = 'ALL' | 'WAITING' | 'PLAYING';

const STATUS_BADGE: Record<CaroGameStatus, string> = {
  WAITING: 'Đang chờ',
  PLAYING: 'Đang chơi',
  FINISHED: 'Vừa xong',
};

export function GamesLobbyPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { user } = useSyncExternalStore(subscribeSession, getSession);

  const [name, setName] = useState('Caro nhanh giữa giờ');
  const [visibility, setVisibility] = useState<CaroVisibility>('PUBLIC');
  const [rule, setRule] = useState<CaroRule>('VN_BLOCK_TWO_ENDS');
  const [turnSeconds, setTurnSeconds] = useState<number>(30);
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState('');

  const [inviteCode, setInviteCode] = useState('');
  const [joiningCode, setJoiningCode] = useState(false);
  const [joinError, setJoinError] = useState('');

  const [filter, setFilter] = useState<StatusFilter>('ALL');

  const nameId = useId();
  const codeId = useId();

  const roomsQuery = useQuery(caroRoomsQuery());
  const rooms = roomsQuery.data ?? [];

  const filteredRooms = rooms.filter((room) => {
    if (filter === 'ALL') return true;
    return room.status === filter;
  });

  async function handleCreateRoom(event: React.FormEvent) {
    event.preventDefault();
    if (creating) return;
    const trimmed = name.trim();
    if (!trimmed || trimmed.length > 60) {
      setCreateError('Tên bàn cần từ 1 đến 60 ký tự.');
      return;
    }

    setCreating(true);
    setCreateError('');
    try {
      const created = await createCaroRoom({ name: trimmed, visibility, rule, turnSeconds });
      if (created.visibility === 'PRIVATE' && created.inviteCode && user) {
        grantCaroAccess(created.id, created.inviteCode, user.id, getSessionGeneration());
      }
      await queryClient.invalidateQueries({ queryKey: caroKeys.list() });
      navigate(`/games/caro/${created.id}`);
    } catch (error) {
      setCreateError(caroApiErrorMessage(error, 'Không thể tạo bàn Caro. Vui lòng thử lại.'));
    } finally {
      setCreating(false);
    }
  }

  async function handleJoinByCode(event: React.FormEvent) {
    event.preventDefault();
    if (joiningCode) return;
    setJoiningCode(true);
    setJoinError('');
    try {
      const room = await joinCaroByCode(inviteCode);
      if (room.visibility === 'PRIVATE' && user) {
        grantCaroAccess(room.id, inviteCode, user.id, getSessionGeneration());
      }
      navigate(`/games/caro/${room.id}`);
    } catch (error) {
      setJoinError(caroApiErrorMessage(error, 'Không tìm thấy bàn với mã này.'));
    } finally {
      setJoiningCode(false);
    }
  }

  function renderPlayerChip(seat: CaroRoomSummary['playerX'], mark: 'X' | 'O') {
    if (!seat) {
      return (
        <span className="games-seat-chip games-seat-chip--empty">
          <b className={`games-mark games-mark--${mark}`}>{mark}</b>
          <span>Trống</span>
        </span>
      );
    }
    return (
      <span className="games-seat-chip">
        <b className={`games-mark games-mark--${mark}`}>{mark}</b>
        <ProfileAvatar className="games-chip-avatar" avatarKey={seat.avatarKey} displayName={seat.displayName} />
        <span className="games-chip-name">{seat.displayName}</span>
      </span>
    );
  }

  return (
    <main className="rooms-container games-lobby" id="room-main" tabIndex={-1}>
      <header className="games-lobby-header">
        <div>
          <h1 className="rooms-display-title">Phòng giải lao</h1>
          <p>
            Thư giãn vài phút giữa các phiên Pomodoro với bàn cờ Caro 15×15 thời gian thực.
            Tạo bàn mới hoặc nhập mã 6 ký tự để thách đấu bạn cùng phòng.
          </p>
        </div>
      </header>

      <section className="games-hero-grid" aria-label="Tạo hoặc vào bàn Caro">
        <form className="games-panel games-create-card" onSubmit={(e) => { void handleCreateRoom(e); }}>
          <div className="games-panel-head">
            <div className="games-panel-icon">
              <Grid3X3 size={20} strokeWidth={2} aria-hidden="true" />
            </div>
            <div>
              <h2>Tạo bàn Caro 1v1</h2>
              <p>Hỗ trợ 2 người chơi chính và tối đa 6 khán giả theo dõi trực tiếp.</p>
            </div>
          </div>

          <div className="games-form-row">
            <label htmlFor={nameId}>Tên bàn</label>
            <input
              id={nameId}
              type="text"
              maxLength={60}
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                if (createError) setCreateError('');
              }}
              placeholder="Ví dụ: Giao lưu sau Pomodoro"
            />
          </div>

          <div className="games-form-split">
            <div className="games-form-row">
              <span>Chế độ bàn</span>
              <div className="games-seg-group" role="group" aria-label="Chế độ bàn">
                <button
                  type="button"
                  className={`games-seg-btn${visibility === 'PUBLIC' ? ' is-active' : ''}`}
                  aria-pressed={visibility === 'PUBLIC'}
                  onClick={() => setVisibility('PUBLIC')}
                >
                  <Users size={15} aria-hidden="true" />
                  <span>Công khai</span>
                </button>
                <button
                  type="button"
                  className={`games-seg-btn${visibility === 'PRIVATE' ? ' is-active' : ''}`}
                  aria-pressed={visibility === 'PRIVATE'}
                  onClick={() => setVisibility('PRIVATE')}
                >
                  <Lock size={15} aria-hidden="true" />
                  <span>Riêng tư</span>
                </button>
              </div>
            </div>

            <div className="games-form-row">
              <span>Thời gian mỗi lượt</span>
              <div className="games-seg-group" role="group" aria-label="Thời gian mỗi lượt">
                {TURN_OPTIONS.map((sec) => (
                  <button
                    key={sec}
                    type="button"
                    className={`games-seg-btn${turnSeconds === sec ? ' is-active' : ''}`}
                    aria-pressed={turnSeconds === sec}
                    onClick={() => setTurnSeconds(sec)}
                  >
                    {sec}s
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="games-form-row">
            <span>Luật thắng</span>
            <div className="games-rule-grid" role="group" aria-label="Luật thắng Caro">
              {(Object.keys(RULE_LABELS) as CaroRule[]).map((key) => (
                <button
                  key={key}
                  type="button"
                  className={`games-rule-card${rule === key ? ' is-active' : ''}`}
                  aria-pressed={rule === key}
                  onClick={() => setRule(key)}
                >
                  <strong>{RULE_LABELS[key].name}</strong>
                  <small>{RULE_LABELS[key].summary}</small>
                </button>
              ))}
            </div>
          </div>

          {createError && (
            <p className="games-form-error" role="alert">{createError}</p>
          )}

          <div className="games-create-actions">
            <button type="submit" className="rooms-button" disabled={creating}>
              <Plus size={18} strokeWidth={2.2} aria-hidden="true" />
              <span>{creating ? 'Đang tạo bàn...' : 'Tạo bàn Caro'}</span>
            </button>
          </div>
        </form>

        <div className="games-side-stack">
          <form className="games-panel games-join-card" onSubmit={(e) => { void handleJoinByCode(e); }}>
            <h2>Vào bằng mã bàn</h2>
            <p>Nhập mã 6 ký tự từ bạn bè để vào thẳng bàn chơi riêng hoặc công khai.</p>
            <div className="games-code-row">
              <label className="rooms-sr-only" htmlFor={codeId}>Mã bàn 6 ký tự</label>
              <input
                id={codeId}
                type="text"
                maxLength={6}
                value={inviteCode}
                onChange={(e) => {
                  setInviteCode(e.target.value.toUpperCase());
                  if (joinError) setJoinError('');
                }}
                placeholder="VD: K7P2M9"
                autoComplete="off"
                spellCheck={false}
              />
              <button type="submit" className="rooms-button" disabled={joiningCode || inviteCode.trim().length < 6}>
                {joiningCode ? 'Đang vào...' : 'Vào bàn'}
              </button>
            </div>
            {joinError && (
              <p className="games-form-error" role="alert">{joinError}</p>
            )}
          </form>

          <aside className="games-panel games-tips-card" aria-label="Lưu ý nhanh">
            <h3>Nhịp chơi nhanh</h3>
            <ul>
              <li>
                <ShieldCheck size={16} aria-hidden="true" />
                <span>Mỗi người tối đa 2 bàn mở cùng lúc; bàn trống tự đóng sau 5 phút.</span>
              </li>
              <li>
                <Timer size={16} aria-hidden="true" />
                <span>Hết giờ lượt hoặc rời mạng quá 15 giây sẽ bị tính thua ván hiện tại.</span>
              </li>
            </ul>
          </aside>
        </div>
      </section>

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
                  {filter === key && <span className="rooms-filter-pill" aria-hidden="true" />}
                  <span className="rooms-filter-label">{label}</span>
                </button>
              ))}
            </div>

            <button
              type="button"
              className="games-refresh-btn"
              onClick={() => { void roomsQuery.refetch(); }}
              disabled={roomsQuery.isFetching}
              aria-label="Làm mới danh sách bàn"
            >
              <RefreshCw size={16} className={roomsQuery.isFetching ? 'is-spinning' : ''} aria-hidden="true" />
              <span>Làm mới</span>
            </button>
          </div>
        </div>

        {roomsQuery.isPending ? (
          <div className="games-table-empty">Đang tải danh sách bàn...</div>
        ) : roomsQuery.isError ? (
          <div className="games-table-empty" role="alert">
            <p>{caroApiErrorMessage(roomsQuery.error, 'Không tải được danh sách bàn.')}</p>
            <button type="button" className="rooms-button" onClick={() => { void roomsQuery.refetch(); }}>
              Thử lại
            </button>
          </div>
        ) : filteredRooms.length === 0 ? (
          <div className="games-table-empty">
            <h3>Chưa có bàn công khai nào phù hợp</h3>
            <p>Hãy tạo bàn Caro đầu tiên ở khung phía trên để mời mọi người cùng chơi.</p>
          </div>
        ) : (
          <ul className="games-table-list">
            {filteredRooms.map((room) => {
              const hasOpenSeat = room.status === 'WAITING' && (!room.playerX || !room.playerO);
              return (
                <li key={room.id} className="games-table-row">
                  <div className="games-table-main">
                    <div className="games-table-title">
                      <h3>{room.name}</h3>
                      <span className={`games-status-pill games-status-pill--${room.status.toLowerCase()}`}>
                        {STATUS_BADGE[room.status]}
                      </span>
                    </div>
                    <p className="games-table-meta">
                      <span>{RULE_LABELS[room.rule].name}</span>
                      <span>·</span>
                      <span>{room.turnSeconds}s / lượt</span>
                      <span>·</span>
                      <span>Mã: {room.inviteCode ?? '—'}</span>
                    </p>
                  </div>

                  <div className="games-table-players">
                    {renderPlayerChip(room.playerX, 'X')}
                    <span className="games-vs" aria-hidden="true">vs</span>
                    {renderPlayerChip(room.playerO, 'O')}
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
                      onClick={() => navigate(`/games/caro/${room.id}`)}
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
    </main>
  );
}
