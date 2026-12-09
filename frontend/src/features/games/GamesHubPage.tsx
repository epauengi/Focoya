import { useId, useMemo, useState, useSyncExternalStore } from 'react';
import { useNavigate } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import { KeyRound } from 'lucide-react';
import { motion, MotionConfig } from 'motion/react';
import { getSession, getSessionGeneration, subscribeSession } from '../../auth/session';
import { GameCard } from './components/GameCard';
import { GameRoomList } from './components/GameRoomList';
import { grantGameAccess } from './engine/gameAccess';
import { gameApiErrorMessage, joinGameByCode } from './engine/gameApi';
import { GAME_CATEGORIES, mergeCatalogWithMeta, type GameCategory } from './engine/gameCatalog';
import { gameCatalogQuery, gameRoomsQuery } from './engine/gameQueries';
import './games.css';
import './game-boards.css';

export function GamesHubPage() {
  const navigate = useNavigate();
  const { user } = useSyncExternalStore(subscribeSession, getSession);
  const [selectedCategory, setSelectedCategory] = useState<'Tất cả' | GameCategory>('Tất cả');
  const [inviteCode, setInviteCode] = useState('');
  const [joiningCode, setJoiningCode] = useState(false);
  const [joinError, setJoinError] = useState('');
  const codeId = useId();

  const catalogQuery = useQuery(gameCatalogQuery());
  const roomsQuery = useQuery(gameRoomsQuery());

  const games = useMemo(() => mergeCatalogWithMeta(catalogQuery.data), [catalogQuery.data]);
  const rooms = useMemo(() => roomsQuery.data ?? [], [roomsQuery.data]);

  const openCountByGame = useMemo(() => {
    const counts = new Map<string, number>();
    for (const room of rooms) {
      if (room.status === 'WAITING' || room.status === 'PLAYING') {
        counts.set(room.gameType, (counts.get(room.gameType) ?? 0) + 1);
      }
    }
    return counts;
  }, [rooms]);

  const filteredGames = useMemo(() => {
    if (selectedCategory === 'Tất cả') return games;
    return games.filter((g) => g.category === selectedCategory);
  }, [games, selectedCategory]);

  async function handleJoinByCode(event: React.FormEvent) {
    event.preventDefault();
    if (joiningCode) return;
    setJoiningCode(true);
    setJoinError('');
    try {
      const room = await joinGameByCode(inviteCode);
      if (room.visibility === 'PRIVATE' && user) {
        grantGameAccess(room.id, inviteCode, user.id, getSessionGeneration());
      }
      navigate(`/games/${room.gameType}/${room.id}`);
    } catch (error) {
      setJoinError(gameApiErrorMessage(error, 'Không tìm thấy bàn với mã này.'));
    } finally {
      setJoiningCode(false);
    }
  }

  return (
    <MotionConfig reducedMotion="user">
      <main className="rooms-container games-lobby" id="room-main" tabIndex={-1}>
        <header className="games-hub-header">
          <div className="games-lobby-header">
            <h1 className="rooms-display-title">Phòng giải lao</h1>
            <p>
              Thư giãn vài phút giữa các phiên Pomodoro cùng {games.length} mini-game 1v1 thời gian thực.
              Chọn một trò chơi bên dưới hoặc nhập mã bàn 6 ký tự để tham gia ngay.
            </p>
          </div>

          <form className="games-panel games-quick-code" onSubmit={(e) => { void handleJoinByCode(e); }}>
            <div className="games-quick-code-head">
              <KeyRound size={16} aria-hidden="true" />
              <span>Vào nhanh bằng mã bàn</span>
            </div>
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
            {joinError && <p className="games-form-error" role="alert">{joinError}</p>}
          </form>
        </header>

        <section className="games-catalog-section" aria-label="Danh mục trò chơi 1v1">
          <div className="games-catalog-bar">
            <h2>Chọn trò chơi ({filteredGames.length})</h2>
            <div className="rooms-filters" role="group" aria-label="Lọc theo nhóm trò chơi">
              {GAME_CATEGORIES.map((category) => (
                <button
                  key={category}
                  type="button"
                  className={`rooms-filter-btn${selectedCategory === category ? ' is-active' : ''}`}
                  aria-pressed={selectedCategory === category}
                  onClick={() => setSelectedCategory(category)}
                >
                  {selectedCategory === category && (
                    <motion.span
                      layoutId="games-cat-pill"
                      className="rooms-filter-pill"
                      transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                      aria-hidden="true"
                    />
                  )}
                  <span className="rooms-filter-label">{category}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="games-catalog-grid">
            {filteredGames.map((game, index) => (
              <motion.div
                key={game.id}
                className="gcard-slot"
                initial={{ opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{
                  duration: 0.26,
                  delay: Math.min(index * 0.03, 0.24),
                  ease: [0.22, 1, 0.36, 1],
                }}
              >
                <GameCard
                  game={game}
                  openTableCount={openCountByGame.get(game.id) ?? 0}
                />
              </motion.div>
            ))}
          </div>
        </section>

        <GameRoomList
          rooms={rooms}
          isPending={roomsQuery.isPending}
          isFetching={roomsQuery.isFetching}
          isError={roomsQuery.isError}
          error={roomsQuery.error}
          showGameBadge
          emptyMessage="Chọn một trò chơi phía trên để tạo bàn mới và mời bạn cùng phòng."
          onRefresh={() => { void roomsQuery.refetch(); }}
        />
      </main>
    </MotionConfig>
  );
}
