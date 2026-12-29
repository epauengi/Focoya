import { useEffect, useId, useState, useSyncExternalStore, type CSSProperties } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Bot, Clock, Layers, Lock, Plus, ShieldCheck, Timer, Users, Zap } from 'lucide-react';
import { MotionConfig } from 'motion/react';
import { getSession, getSessionGeneration, subscribeSession } from '../../auth/session';
import { RULE_LABELS, type CaroRule } from './caroTypes';
import { GameRoomList } from './components/GameRoomList';
import { GameThumbnail } from './components/GameThumbnails';
import { grantGameAccess } from './engine/gameAccess';
import { createGameRoom, gameApiErrorMessage, joinGameByCode } from './engine/gameApi';
import { resolveGameSlug, STATIC_GAME_CATALOG } from './engine/gameCatalog';
import { gameKeys, gameRoomsQuery } from './engine/gameQueries';
import { BOT_DIFFICULTY_LABELS, type BotDifficulty, type GameVisibility } from './engine/gameTypes';
import './games.css';
import './game-boards.css';

export function GameLobbyPage() {
  const { gameType: rawType } = useParams();
  const gameType = resolveGameSlug(rawType);
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { user } = useSyncExternalStore(subscribeSession, getSession);

  const meta = gameType ? STATIC_GAME_CATALOG[gameType] : null;
  const [name, setName] = useState(() => meta?.defaultRoomName ?? 'Bàn chơi mới');
  const [visibility, setVisibility] = useState<GameVisibility>('PUBLIC');
  const [turnSeconds, setTurnSeconds] = useState<number>(() => meta?.defaultTurnSeconds ?? 30);
  const [gomokuRule, setGomokuRule] = useState<CaroRule>('VN_BLOCK_TWO_ENDS');
  const [monopolyMaxRounds, setMonopolyMaxRounds] = useState<number>(40);
  const [monopolyMaxPlayers, setMonopolyMaxPlayers] = useState<number>(4);
  const [werewolfMaxPlayers, setWerewolfMaxPlayers] = useState<number>(6);
  const [monopolyBotSpeed, setMonopolyBotSpeed] = useState<'RELAXED' | 'NORMAL' | 'FAST'>('NORMAL');
  const [arenaStage, setArenaStage] = useState<string>('autumn');
  const [arenaRoundsToWin, setArenaRoundsToWin] = useState<number>(2);
  const [botDifficulty, setBotDifficulty] = useState<BotDifficulty>('MEDIUM');
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState('');

  const [inviteCode, setInviteCode] = useState('');
  const [joiningCode, setJoiningCode] = useState(false);
  const [joinError, setJoinError] = useState('');

  const nameId = useId();
  const codeId = useId();

  useEffect(() => {
    if (!meta) return;
    setName(meta.defaultRoomName);
    setTurnSeconds(meta.defaultTurnSeconds);
    setCreateError('');
  }, [meta]);

  const roomsQuery = useQuery({
    ...gameRoomsQuery(gameType ?? undefined),
    enabled: Boolean(gameType),
  });

  if (!gameType || !meta) {
    return (
      <main className="rooms-container games-lobby" id="room-main" tabIndex={-1}>
        <div className="games-table-empty">
          <h1>Không tìm thấy trò chơi</h1>
          <p>Trò chơi này không tồn tại hoặc đã được chuyển tên.</p>
          <Link to="/games" className="rooms-button">Quay lại Phòng giải lao</Link>
        </div>
      </main>
    );
  }

  async function handleCreateRoom(event: React.FormEvent) {
    event.preventDefault();
    if (creating || !gameType) return;
    const trimmed = name.trim();
    if (!trimmed || trimmed.length > 60) {
      setCreateError('Tên bàn cần từ 1 đến 60 ký tự.');
      return;
    }

    setCreating(true);
    setCreateError('');
    try {
      const config = gameType === 'gomoku'
        ? { rule: gomokuRule }
        : gameType === 'monopoly'
          ? { maxRounds: monopolyMaxRounds, maxPlayers: monopolyMaxPlayers, botSpeed: monopolyBotSpeed }
          : gameType === 'ludo'
            ? { maxPlayers: monopolyMaxPlayers, pawnsToWin: 4, botSpeed: monopolyBotSpeed }
            : gameType === 'werewolf'
              ? { maxPlayers: werewolfMaxPlayers }
              : gameType === 'solo-arena'
                ? { stage: arenaStage, roundsToWin: arenaRoundsToWin }
                : {};
      const created = await createGameRoom({
        gameType,
        name: trimmed,
        visibility,
        turnSeconds,
        config,
      });
      if (created.visibility === 'PRIVATE' && created.inviteCode && user) {
        grantGameAccess(created.id, created.inviteCode, user.id, getSessionGeneration());
      }
      await queryClient.invalidateQueries({ queryKey: gameKeys.list() });
      await queryClient.invalidateQueries({ queryKey: gameKeys.list(gameType) });
      navigate(`/games/${created.gameType}/${created.id}`);
    } catch (error) {
      setCreateError(gameApiErrorMessage(error, 'Không thể tạo bàn chơi. Vui lòng thử lại.'));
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

  async function handleQuickPlayBot() {
    if (creating || !gameType || !meta) return;
    setCreating(true);
    setCreateError('');
    try {
      const botCount = gameType === 'monopoly' || gameType === 'ludo'
        ? monopolyMaxPlayers - 1
        : gameType === 'werewolf'
          ? werewolfMaxPlayers - 1
          : 1;
      const config = gameType === 'gomoku'
        ? { rule: gomokuRule }
        : gameType === 'monopoly'
          ? { maxRounds: monopolyMaxRounds, maxPlayers: monopolyMaxPlayers, botSpeed: monopolyBotSpeed }
          : gameType === 'ludo'
            ? { maxPlayers: monopolyMaxPlayers, pawnsToWin: 4, botSpeed: monopolyBotSpeed }
            : gameType === 'werewolf'
              ? { maxPlayers: werewolfMaxPlayers }
              : gameType === 'solo-arena'
                ? { stage: arenaStage, roundsToWin: arenaRoundsToWin }
                : {};
      const created = await createGameRoom({
        gameType,
        name: `${meta.name} với Bot`,
        visibility: 'PRIVATE',
        turnSeconds,
        config,
        botCount,
        botDifficulty,
      });
      if (created.visibility === 'PRIVATE' && created.inviteCode && user) {
        grantGameAccess(created.id, created.inviteCode, user.id, getSessionGeneration());
      }
      await queryClient.invalidateQueries({ queryKey: gameKeys.list() });
      await queryClient.invalidateQueries({ queryKey: gameKeys.list(gameType) });
      navigate(`/games/${created.gameType}/${created.id}?autostart=1`);
    } catch (error) {
      setCreateError(gameApiErrorMessage(error, 'Không thể tạo bàn chơi với Bot. Vui lòng thử lại.'));
    } finally {
      setCreating(false);
    }
  }

  return (
    <MotionConfig reducedMotion="user">
      <main className="rooms-container games-lobby" id="room-main" tabIndex={-1}>
        <div className="game-lobby-breadcrumb">
          <Link to="/games" className="rooms-back">
            <ArrowLeft size={16} aria-hidden="true" />
            <span>Tất cả trò chơi</span>
          </Link>
        </div>

        <header
          className="game-lobby-hero"
          style={{ '--game-accent': meta.accentColor } as CSSProperties}
        >
          <div className="game-lobby-thumb">
            <GameThumbnail gameType={meta.id} />
          </div>
          <div className="game-lobby-intro">
            <h1 className="rooms-display-title">{meta.name}</h1>
            <p>{meta.rulesSummary}</p>
            <div className="game-lobby-meta">
              <span>
                <Layers size={14} aria-hidden="true" />
                {meta.category}
              </span>
              <span>
                {meta.mode === 'SIMULTANEOUS' ? <Zap size={14} aria-hidden="true" /> : <Users size={14} aria-hidden="true" />}
                {meta.mode === 'SIMULTANEOUS'
                  ? 'Đấu đồng thời'
                  : (meta.maxPlayers ?? 2) > 2
                    ? `Theo lượt ${meta.minPlayers ?? 2}–${meta.maxPlayers} người`
                    : 'Theo lượt 1v1'}
              </span>
              <span>
                <Clock size={14} aria-hidden="true" />
                {meta.estimatedDuration}
              </span>
            </div>
          </div>
        </header>

        <section className="games-hero-grid" aria-label={`Tạo hoặc vào bàn ${meta.name}`}>
          <form className="games-panel games-create-card" onSubmit={(e) => { void handleCreateRoom(e); }}>
            <div className="games-panel-head">
              <div>
                <h2>Tạo bàn {meta.name}</h2>
                <p>
                  {(meta.maxPlayers ?? 2) > 2
                    ? `Hỗ trợ ${meta.minPlayers ?? 2}–${meta.maxPlayers} người chơi chính và tối đa 6 khán giả theo dõi trực tiếp.`
                    : 'Hỗ trợ 2 người chơi chính và tối đa 6 khán giả theo dõi trực tiếp.'}
                </p>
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

              {meta.allowedTurnSeconds.length > 1 && (
                <div className="games-form-row">
                  <span>{meta.mode === 'SIMULTANEOUS' ? 'Thời lượng trận' : 'Thời gian mỗi lượt'}</span>
                  <div className="games-seg-group" role="group" aria-label="Thời gian">
                    {meta.allowedTurnSeconds.map((sec) => (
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
              )}
            </div>

            {gameType === 'gomoku' && (
              <div className="games-form-row">
                <span>Luật thắng Caro</span>
                <div className="games-rule-grid" role="group" aria-label="Luật thắng Caro">
                  {(Object.keys(RULE_LABELS) as CaroRule[]).map((key) => (
                    <button
                      key={key}
                      type="button"
                      className={`games-rule-card${gomokuRule === key ? ' is-active' : ''}`}
                      aria-pressed={gomokuRule === key}
                      onClick={() => setGomokuRule(key)}
                    >
                      <strong>{RULE_LABELS[key].name}</strong>
                      <small>{RULE_LABELS[key].summary}</small>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {(gameType === 'monopoly' || gameType === 'ludo') && (
              <>
                <div className="games-form-row">
                  <span>Số người chơi tối đa</span>
                  <div className="games-seg-group" role="group" aria-label="Số người chơi tối đa">
                    {[2, 3, 4].map((count) => (
                      <button
                        key={count}
                        type="button"
                        className={`games-seg-btn${monopolyMaxPlayers === count ? ' is-active' : ''}`}
                        aria-pressed={monopolyMaxPlayers === count}
                        onClick={() => setMonopolyMaxPlayers(count)}
                      >
                        {count} người
                      </button>
                    ))}
                  </div>
                </div>
                {gameType === 'monopoly' && (
                  <div className="games-form-row">
                    <span>Giới hạn số vòng chơi</span>
                    <div className="games-seg-group" role="group" aria-label="Giới hạn số vòng chơi">
                      {[
                        { value: 30, label: '30 vòng (Nhanh)' },
                        { value: 40, label: '40 vòng (Chuẩn)' },
                        { value: 50, label: '50 vòng (Dài)' },
                        { value: 0, label: 'Tới phá sản' },
                      ].map((opt) => (
                        <button
                          key={opt.value}
                          type="button"
                          className={`games-seg-btn${monopolyMaxRounds === opt.value ? ' is-active' : ''}`}
                          aria-pressed={monopolyMaxRounds === opt.value}
                          onClick={() => setMonopolyMaxRounds(opt.value)}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
                <div className="games-form-row">
                  <span>Tốc độ lượt Bot</span>
                  <div className="games-seg-group" role="group" aria-label="Tốc độ lượt Bot">
                    {([
                      { value: 'RELAXED', label: 'Chậm rãi' },
                      { value: 'NORMAL', label: 'Chuẩn' },
                      { value: 'FAST', label: 'Nhanh' },
                    ] as const).map((opt) => (
                      <button
                        key={opt.value}
                        type="button"
                        className={`games-seg-btn${monopolyBotSpeed === opt.value ? ' is-active' : ''}`}
                        aria-pressed={monopolyBotSpeed === opt.value}
                        onClick={() => setMonopolyBotSpeed(opt.value)}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
              </>
            )}

            {gameType === 'werewolf' && (
              <div className="games-form-row">
                <span>Số người chơi trong làng</span>
                <div className="games-seg-group" role="group" aria-label="Số người chơi trong làng">
                  {[4, 5, 6].map((count) => (
                    <button
                      key={count}
                      type="button"
                      className={`games-seg-btn${werewolfMaxPlayers === count ? ' is-active' : ''}`}
                      aria-pressed={werewolfMaxPlayers === count}
                      onClick={() => setWerewolfMaxPlayers(count)}
                    >
                      {count} người
                    </button>
                  ))}
                </div>
              </div>
            )}

            {gameType === 'solo-arena' && (
              <>
                <div className="games-form-row">
                  <span>Võ đài</span>
                  <div className="games-seg-group" role="group" aria-label="Chọn võ đài">
                    {[
                      { value: 'autumn', label: 'Làng Mùa Thu' },
                      { value: 'sakura', label: 'Vườn Anh Đào' },
                      { value: 'sunset', label: 'Hoàng Hôn' },
                      { value: 'space', label: 'Trạm Vũ Trụ' },
                      { value: 'rainy', label: 'Phố Mưa Đêm' },
                    ].map((st) => (
                      <button
                        key={st.value}
                        type="button"
                        className={`games-seg-btn${arenaStage === st.value ? ' is-active' : ''}`}
                        aria-pressed={arenaStage === st.value}
                        onClick={() => setArenaStage(st.value)}
                      >
                        {st.label}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="games-form-row">
                  <span>Thể thức hiệp đấu</span>
                  <div className="games-seg-group" role="group" aria-label="Thể thức hiệp đấu">
                    {[
                      { value: 2, label: 'BO3 (Chạm 2 thắng)' },
                      { value: 1, label: 'BO1 (1 hiệp quyết định)' },
                    ].map((opt) => (
                      <button
                        key={opt.value}
                        type="button"
                        className={`games-seg-btn${arenaRoundsToWin === opt.value ? ' is-active' : ''}`}
                        aria-pressed={arenaRoundsToWin === opt.value}
                        onClick={() => setArenaRoundsToWin(opt.value)}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
              </>
            )}

            {createError && <p className="games-form-error" role="alert">{createError}</p>}

            <div className="games-bot-quick-row">
              <div className="games-bot-diff-wrap" role="group" aria-label="Độ khó Bot">
                <Bot size={16} aria-hidden="true" />
                <span>Độ khó Bot</span>
                {(['EASY', 'MEDIUM', 'HARD'] as BotDifficulty[]).map((diff) => (
                  <button
                    key={diff}
                    type="button"
                    className={`games-seg-btn games-bot-diff-pill${botDifficulty === diff ? ' is-active' : ''}`}
                    aria-pressed={botDifficulty === diff}
                    onClick={() => setBotDifficulty(diff)}
                  >
                    {BOT_DIFFICULTY_LABELS[diff]}
                  </button>
                ))}
              </div>
              <button
                type="button"
                className="games-bot-play-btn"
                disabled={creating}
                onClick={() => { void handleQuickPlayBot(); }}
              >
                <Bot size={17} aria-hidden="true" />
                <span>
                  {gameType === 'monopoly' || gameType === 'ludo'
                    ? `Chơi ngay với ${monopolyMaxPlayers - 1} Bot`
                    : gameType === 'werewolf'
                      ? `Chơi ngay với ${werewolfMaxPlayers - 1} Bot`
                      : 'Chơi ngay với Bot'}
                </span>
              </button>
            </div>

            <div className="games-create-actions">
              <button type="submit" className="rooms-button" disabled={creating}>
                <Plus size={18} strokeWidth={2.2} aria-hidden="true" />
                <span>{creating ? 'Đang tạo bàn...' : 'Tạo bàn ngay'}</span>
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
              {joinError && <p className="games-form-error" role="alert">{joinError}</p>}
            </form>

            <aside className="games-panel games-tips-card" aria-label="Lưu ý nhanh">
              <h3>Quy tắc phòng chơi</h3>
              <ul>
                <li>
                  <ShieldCheck size={16} aria-hidden="true" />
                  <span>Mỗi người tối đa 2 bàn mở cùng lúc; bàn trống tự đóng sau 5 phút.</span>
                </li>
                <li>
                  <Timer size={16} aria-hidden="true" />
                  <span>Mất kết nối quá 15 giây trong khi đấu sẽ bị xử thua ván hiện tại.</span>
                </li>
              </ul>
            </aside>
          </div>
        </section>

        <GameRoomList
          rooms={roomsQuery.data ?? []}
          isPending={roomsQuery.isPending}
          isFetching={roomsQuery.isFetching}
          isError={roomsQuery.isError}
          error={roomsQuery.error}
          showGameBadge={false}
          emptyMessage={`Chưa có bàn ${meta.name} công khai nào. Hãy tạo bàn đầu tiên phía trên!`}
          onRefresh={() => { void roomsQuery.refetch(); }}
        />
      </main>
    </MotionConfig>
  );
}
