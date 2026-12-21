import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router';
import {
  Building2,
  ChevronDown,
  ChevronUp,
  Dices,
  KeyRound,
  Landmark,
  ShieldAlert,
  Sparkles,
  UserCheck,
  X,
} from 'lucide-react';
import { ProfileAvatar } from '../../profile/ProfileAvatar';
import {
  playBuildThump,
  playCardFlip,
  playCoinChime,
  playDiceRoll,
} from '../engine/gameSound';
import { slotsForMaxPlayers, type PlayerSlot } from '../engine/gameTypes';
import type { GameBoardProps } from './boardTypes';
import { MonopolySceneController, type MonopolyCameraMode } from './monopoly/monopolyScene3D';
import {
  formatVnd,
  getGroupTileIndices,
  GROUP_LABELS,
  hasFullGroup,
  isBuyableTile,
  parseMonopolyState,
  VIETNAM_TILES,
  type MonopolyTileDef,
} from './monopoly/monopolyTypes';
import './monopoly/monopoly.css';

export function MonopolyBoard({
  gameState,
  mySlot,
  canAct,
  soundEnabled,
  onAction,
}: GameBoardProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const controllerRef = useRef<MonopolySceneController | null>(null);
  const [webglFailed, setWebglFailed] = useState(false);
  const [cameraMode, setCameraMode] = useState<MonopolyCameraMode>('overview');
  const [selectedTileIdx, setSelectedTileIdx] = useState<number | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [logOpen, setLogOpen] = useState(true);
  const [dismissedCardSeq, setDismissedCardSeq] = useState<number>(0);

  const prevRollSeqRef = useRef<number | null>(null);
  const prevCardSeqRef = useRef<number | null>(null);
  const prevOwnedSumRef = useRef<number | null>(null);
  const prevHouseSumRef = useRef<number | null>(null);
  const prevWinnerRef = useRef<PlayerSlot | null>(null);

  const mono = useMemo(() => parseMonopolyState(gameState.state), [gameState.state]);

  // Mount Three.js scene once
  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    let ctrl: MonopolySceneController;
    try {
      ctrl = new MonopolySceneController(host, (tileIdx) => {
        setSelectedTileIdx(tileIdx);
      });
      controllerRef.current = ctrl;
    } catch {
      setWebglFailed(true);
      return;
    }
    return () => {
      controllerRef.current = null;
      ctrl.dispose();
    };
  }, []);

  // Sync /character 3D avatars for all seats
  useEffect(() => {
    controllerRef.current?.syncCharacters(gameState.seats);
  }, [gameState.seats]);

  // Sync game state + audio cues
  useEffect(() => {
    if (!mono) return;
    controllerRef.current?.syncState(mono, gameState.currentTurn);

    if (prevRollSeqRef.current !== null && mono.rollSeq > prevRollSeqRef.current) {
      playDiceRoll(soundEnabled);
    }
    prevRollSeqRef.current = mono.rollSeq;

    const cardSeq = mono.lastCard?.seq ?? 0;
    if (prevCardSeqRef.current !== null && cardSeq > prevCardSeqRef.current) {
      playCardFlip(soundEnabled);
    }
    prevCardSeqRef.current = cardSeq;

    const ownedSum = mono.owners.reduce((acc, o) => acc + (o ? 1 : 0), 0);
    if (prevOwnedSumRef.current !== null && ownedSum > prevOwnedSumRef.current) {
      playCoinChime(soundEnabled);
      if (gameState.currentTurn) {
        controllerRef.current?.triggerCelebrate(gameState.currentTurn);
      }
    }
    prevOwnedSumRef.current = ownedSum;

    const houseSum = mono.houses.reduce((acc, h) => acc + h, 0);
    if (prevHouseSumRef.current !== null && houseSum > prevHouseSumRef.current) {
      playBuildThump(soundEnabled);
    }
    prevHouseSumRef.current = houseSum;

    if (gameState.winner && gameState.winner !== prevWinnerRef.current) {
      controllerRef.current?.triggerCelebrate(gameState.winner);
    }
    prevWinnerRef.current = gameState.winner;
  }, [mono, gameState.currentTurn, gameState.winner, soundEnabled]);

  useEffect(() => {
    controllerRef.current?.setSelectedTile(selectedTileIdx);
  }, [selectedTileIdx]);

  const handleCameraChange = (mode: MonopolyCameraMode) => {
    setCameraMode(mode);
    controllerRef.current?.setCameraMode(mode);
  };

  const myPlayer = mono && mySlot ? mono.players[mySlot] : null;
  const activeTurn = gameState.currentTurn;
  const isMyTurn = Boolean(canAct && activeTurn && mySlot === activeTurn);

  const pendingTileDef = mono?.pendingTile !== null && mono?.pendingTile !== undefined
    ? VIETNAM_TILES[mono.pendingTile]
    : null;

  const selectedTileDef: MonopolyTileDef | null =
    selectedTileIdx !== null ? VIETNAM_TILES[selectedTileIdx] : null;

  const ownedTileList = useMemo(() => {
    if (!mono || !mySlot) return [];
    return VIETNAM_TILES.filter((t) => mono.owners[t.index] === mySlot);
  }, [mono, mySlot]);

  const activeCard = mono?.lastCard && mono.lastCard.seq > dismissedCardSeq ? mono.lastCard : null;

  if (!mono) {
    return (
      <div className="mono-root" style={{ display: 'grid', placeItems: 'center' }}>
        <p className="mono-dock-status">Đang tải bàn cờ Việt Nam 3D…</p>
      </div>
    );
  }

  const recentLogs = mono.logs.slice(-5).reverse();

  // Helper checks for Sổ Đỏ actions
  const computeTileActions = (tile: MonopolyTileDef) => {
    const owner = mono.owners[tile.index];
    const isOwner = Boolean(mySlot && owner === mySlot);
    const level = mono.houses[tile.index];
    const isMortgaged = mono.mortgaged[tile.index];
    const groupIndices = getGroupTileIndices(tile.group);
    const hasMonopoly = Boolean(mySlot && hasFullGroup(mono.owners, mySlot, tile.group));
    const groupHasMortgaged = groupIndices.some((i) => mono.mortgaged[i]);
    const groupHasHouses = groupIndices.some((i) => mono.houses[i] > 0);
    const minHouse = groupIndices.length ? Math.min(...groupIndices.map((i) => mono.houses[i])) : 0;
    const maxHouse = groupIndices.length ? Math.max(...groupIndices.map((i) => mono.houses[i])) : 0;
    const phase = mono.phase;
    const cash = myPlayer?.cash ?? 0;

    const canBuild =
      isMyTurn && isOwner && tile.type === 'PROPERTY'
      && (phase === 'ROLL' || phase === 'MANAGE')
      && hasMonopoly && !groupHasMortgaged && level < 5
      && level <= minHouse && cash >= tile.houseCost;

    const canSell =
      isMyTurn && isOwner && tile.type === 'PROPERTY'
      && (phase === 'ROLL' || phase === 'MANAGE' || phase === 'BUY_DECISION' || phase === 'DEBT')
      && level > 0 && level >= maxHouse;

    const canMortgage =
      isMyTurn && isOwner && isBuyableTile(tile)
      && (phase === 'ROLL' || phase === 'MANAGE' || phase === 'BUY_DECISION' || phase === 'DEBT')
      && !isMortgaged && (tile.type !== 'PROPERTY' || !groupHasHouses);

    const unmortgageCost = Math.ceil(tile.price * 0.55);
    const canUnmortgage =
      isMyTurn && isOwner && isBuyableTile(tile)
      && (phase === 'ROLL' || phase === 'MANAGE')
      && isMortgaged && cash >= unmortgageCost;

    return {
      owner,
      isOwner,
      level,
      isMortgaged,
      hasMonopoly,
      canBuild,
      canSell,
      canMortgage,
      canUnmortgage,
      unmortgageCost,
      mortgageGain: Math.floor(tile.price / 2),
      sellGain: Math.floor(tile.houseCost / 2),
    };
  };

  const displaySlots: PlayerSlot[] = gameState.status === 'WAITING'
    ? slotsForMaxPlayers(gameState.maxPlayers).filter((s) => Boolean(gameState.seats[s]))
    : mono.turnOrder;
  const activeSeatName = activeTurn ? (gameState.seats[activeTurn]?.displayName ?? activeTurn) : '';

  return (
    <div className="mono-root" role="region" aria-label="Bàn cờ Cờ Tỷ Phú Việt Nam 3D">
      {!webglFailed ? (
        <div ref={hostRef} className="mono-canvas-host" />
      ) : (
        <div className="mono-fallback-grid">
          {VIETNAM_TILES.map((tile) => {
            const owner = mono.owners[tile.index];
            return (
              <button
                key={tile.index}
                type="button"
                className="mono-fallback-tile"
                style={{ borderTop: `4px solid ${tile.groupColor}` }}
                onClick={() => setSelectedTileIdx(tile.index)}
              >
                <strong>{tile.index}. {tile.name}</strong>
                <div style={{ fontSize: 11, opacity: 0.8 }}>
                  {tile.price > 0 ? formatVnd(tile.price) : tile.subtitle}
                  {owner ? ` · ${owner}` : ''}
                </div>
              </button>
            );
          })}
        </div>
      )}

      {/* Top HUD */}
      <div className="mono-hud-top">
        <div className="mono-players-strip">
          {displaySlots.map((slot) => {
            const seat = gameState.seats[slot];
            const ps = mono.players[slot];
            const isTurn = activeTurn === slot && gameState.status === 'PLAYING';
            const tileHere = VIETNAM_TILES[ps.position];
            return (
              <div
                key={slot}
                className={`mono-player-pill mono-player-pill--${slot}${isTurn ? ' is-active' : ''}${ps.eliminated ? ' is-eliminated' : ''}`}
              >
                <div className="mono-avatar-wrap">
                  <ProfileAvatar
                    className="mono-avatar"
                    avatarKey={seat?.avatarKey ?? null}
                    displayName={seat?.displayName ?? slot}
                  />
                  <span className="mono-slot-dot">{slot.slice(1)}</span>
                </div>
                <div className="mono-player-meta">
                  <span className="mono-player-name">
                    {seat?.displayName ?? `Người chơi ${slot.slice(1)}`}
                    {mySlot === slot ? ' (Bạn)' : ''}
                    {seat?.bot ? ' · BOT' : ''}
                  </span>
                  <span className="mono-player-cash">
                    {ps.eliminated ? 'Đã loại' : formatVnd(ps.cash)}
                  </span>
                  <span className="mono-player-sub">
                    {ps.eliminated ? (
                      <span className="mono-badge mono-badge--out">Phá sản</span>
                    ) : (
                      <>
                        <span>{ps.ownedCount} đất</span>
                        <span>·</span>
                        <span title="Vị trí hiện tại">{tileHere.name}</span>
                        {ps.inJail && <span className="mono-badge mono-badge--jail">Tù</span>}
                        {ps.jailCards > 0 && <span className="mono-badge mono-badge--card">Thẻ ×{ps.jailCards}</span>}
                      </>
                    )}
                  </span>
                </div>
              </div>
            );
          })}
        </div>

        <div className="mono-hud-center">
          <span className="mono-round-pill">
            {mono.maxRounds > 0 ? `Vòng ${mono.round}/${mono.maxRounds}` : `Vòng ${mono.round}`}
            {' · '}
            {mono.dice[0]} + {mono.dice[1]}
          </span>
          <div className="mono-cam-switch" role="group" aria-label="Góc nhìn camera 3D">
            {(
              [
                ['overview', 'Toàn cảnh'],
                ['follow', 'Theo nhân vật'],
                ['top', 'Trên xuống'],
              ] as const
            ).map(([mode, label]) => (
              <button
                key={mode}
                type="button"
                className={`mono-cam-btn${cameraMode === mode ? ' is-active' : ''}`}
                aria-pressed={cameraMode === mode}
                onClick={() => handleCameraChange(mode)}
              >
                {label}
              </button>
            ))}
          </div>
          {gameState.status === 'WAITING' && (
            <Link to="/character" className="mono-char-link">
              <UserCheck size={12} aria-hidden="true" />
              <span>Đổi ngoại hình /character</span>
            </Link>
          )}
        </div>
      </div>

      {/* Chance / Community Chest reveal card */}
      {activeCard && gameState.status === 'PLAYING' && (
        <div className={`mono-card-toast mono-card-toast--${activeCard.deck}`} role="status">
          <div className="mono-card-head">
            <span className="mono-card-deck">
              <Sparkles size={13} style={{ display: 'inline', verticalAlign: '-2px', marginRight: 4 }} />
              {activeCard.deck === 'CHANCE' ? 'THẺ CƠ HỘI' : 'THẺ KHÍ VẬN'} · {activeCard.actor}
            </span>
            <button
              type="button"
              className="mono-icon-close"
              aria-label="Đóng thẻ"
              onClick={() => setDismissedCardSeq(activeCard.seq)}
            >
              <X size={14} />
            </button>
          </div>
          <h4>{activeCard.title}</h4>
          <p>{activeCard.description}</p>
        </div>
      )}

      {/* Activity Ticker */}
      {recentLogs.length > 0 && (
        <div className="mono-log-box">
          <button
            type="button"
            className="mono-log-toggle"
            onClick={() => setLogOpen((o) => !o)}
          >
            <span>Diễn biến mới nhất</span>
            {logOpen ? <ChevronDown size={14} /> : <ChevronUp size={14} />}
          </button>
          {logOpen && (
            <ul className="mono-log-list">
              {recentLogs.map((log) => (
                <li
                  key={log.seq}
                  className={log.tone === 'good' ? 'is-good' : log.tone === 'warn' ? 'is-warn' : undefined}
                >
                  {log.actor ? <strong>{log.actor}: </strong> : null}
                  {log.text}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {/* Bottom Action Dock */}
      <div className="mono-dock">
        {gameState.status !== 'PLAYING' ? (
          <span className="mono-dock-status">
            {gameState.status === 'WAITING'
              ? 'Nhấn "Sẵn sàng" ở cột bên phải để bắt đầu ván Cờ Tỷ Phú Việt Nam.'
              : 'Ván đấu đã kết thúc. Nhấn vào bất kỳ ô đất nào để xem chi tiết.'}
          </span>
        ) : myPlayer?.eliminated ? (
          <span className="mono-dock-status">
            Bạn đã phá sản — đang theo dõi phần còn lại của ván đấu.
          </span>
        ) : !isMyTurn ? (
          <>
            <span className="mono-dock-status">
              Đang chờ {activeSeatName} thực hiện lượt...
            </span>
            {mySlot && (
              <button type="button" className="mono-btn" onClick={() => setDrawerOpen((v) => !v)}>
                <Landmark size={15} />
                <span>Sổ đỏ ({ownedTileList.length})</span>
              </button>
            )}
          </>
        ) : mono.phase === 'ROLL' && myPlayer ? (
          <>
            {myPlayer.inJail && (
              <>
                <button
                  type="button"
                  className="mono-btn"
                  disabled={myPlayer.cash < 50}
                  onClick={() => onAction('PAY_JAIL_FINE')}
                >
                  Trả 50 Tr ra tù
                </button>
                {myPlayer.jailCards > 0 && (
                  <button
                    type="button"
                    className="mono-btn mono-btn--jade"
                    onClick={() => onAction('USE_JAIL_CARD')}
                  >
                    <KeyRound size={15} />
                    <span>Dùng thẻ ra tù</span>
                  </button>
                )}
              </>
            )}
            <button
              type="button"
              className="mono-btn mono-btn--gold"
              onClick={() => onAction('ROLL_DICE')}
            >
              <Dices size={18} />
              <span>{myPlayer.inJail ? 'Tung đôi để ra tù' : 'Tung xúc xắc'}</span>
            </button>
            <button type="button" className="mono-btn" onClick={() => setDrawerOpen((v) => !v)}>
              <Landmark size={15} />
              <span>Sổ đỏ ({ownedTileList.length})</span>
            </button>
          </>
        ) : mono.phase === 'BUY_DECISION' && pendingTileDef && myPlayer ? (
          <>
            <span className="mono-dock-status">
              Đến <strong>{pendingTileDef.name}</strong> ({pendingTileDef.subtitle})
            </span>
            <button
              type="button"
              className="mono-btn mono-btn--gold"
              disabled={myPlayer.cash < pendingTileDef.price}
              onClick={() => onAction('BUY_PROPERTY')}
            >
              <Building2 size={16} />
              <span>Mua {formatVnd(pendingTileDef.price)}</span>
            </button>
            <button type="button" className="mono-btn" onClick={() => onAction('SKIP_PROPERTY')}>
              Bỏ qua
            </button>
            <button type="button" className="mono-btn" onClick={() => setDrawerOpen(true)}>
              <Landmark size={15} />
              <span>Sổ đỏ</span>
            </button>
          </>
        ) : mono.phase === 'DEBT' && myPlayer ? (
          <>
            <span className="mono-dock-status" style={{ color: '#fcd34d' }}>
              <ShieldAlert size={15} style={{ display: 'inline', verticalAlign: '-3px', marginRight: 5 }} />
              Đang nợ {formatVnd(-myPlayer.cash)} — bán nhà hoặc thế chấp để tiếp tục
            </span>
            <button type="button" className="mono-btn mono-btn--gold" onClick={() => setDrawerOpen(true)}>
              <Landmark size={15} />
              <span>Quản lý tài sản</span>
            </button>
            <button type="button" className="mono-btn mono-btn--danger" onClick={() => onAction('DECLARE_BANKRUPTCY')}>
              Phá sản
            </button>
          </>
        ) : (
          <>
            <button type="button" className="mono-btn" onClick={() => setDrawerOpen((v) => !v)}>
              <Landmark size={15} />
              <span>Sổ đỏ & Xây nhà ({ownedTileList.length})</span>
            </button>
            <button
              type="button"
              className="mono-btn mono-btn--gold"
              onClick={() => onAction('END_TURN')}
            >
              {mono.extraRollPending && !myPlayer?.inJail ? 'Tung tiếp (Đôi!)' : 'Kết thúc lượt'}
            </button>
          </>
        )}
      </div>

      {/* Portfolio Drawer */}
      {drawerOpen && (
        <aside className="mono-drawer" aria-label="Danh sách Sổ đỏ của tôi">
          <div className="mono-drawer-head">
            <h3>Sổ đỏ của tôi ({ownedTileList.length})</h3>
            <button type="button" className="mono-icon-close" aria-label="Đóng danh sách" onClick={() => setDrawerOpen(false)}>
              <X size={15} />
            </button>
          </div>
          <div className="mono-drawer-list">
            {ownedTileList.length === 0 ? (
              <p style={{ fontSize: 12.5, color: '#94a3b8', padding: 12, margin: 0 }}>
                Bạn chưa sở hữu địa danh nào. Hãy tung xúc xắc và đầu tư bất động sản!
              </p>
            ) : (
              ownedTileList.map((tile) => {
                const lvl = mono.houses[tile.index];
                const mortgaged = mono.mortgaged[tile.index];
                const hasSet = mySlot ? hasFullGroup(mono.owners, mySlot, tile.group) : false;
                return (
                  <button
                    key={tile.index}
                    type="button"
                    className="mono-prop-row"
                    onClick={() => setSelectedTileIdx(tile.index)}
                  >
                    <span className="mono-prop-swatch" style={{ background: tile.groupColor }} />
                    <div className="mono-prop-info">
                      <strong>{tile.name}</strong>
                      <small>
                        {mortgaged
                          ? 'Đang thế chấp'
                          : lvl === 5
                            ? 'Khách sạn'
                            : lvl > 0
                              ? `${lvl} nhà phố`
                              : hasSet
                                ? 'Đủ bộ màu (×2 thuê)'
                                : (tile.group ? GROUP_LABELS[tile.group] : tile.subtitle)}
                      </small>
                    </div>
                    <span style={{ fontSize: 12, fontWeight: 700, color: '#fde68a' }}>
                      {formatVnd(tile.price)}
                    </span>
                  </button>
                );
              })
            )}
          </div>
        </aside>
      )}

      {/* Sổ Đỏ Tile Inspector Modal */}
      {selectedTileDef && (() => {
        const info = computeTileActions(selectedTileDef);
        const ownerSeat = info.owner ? gameState.seats[info.owner] : null;
        return (
          <div className="mono-overlay" role="dialog" aria-modal="true" onClick={() => setSelectedTileIdx(null)}>
            <div className="mono-deed-card" onClick={(e) => e.stopPropagation()}>
              <div className="mono-deed-banner" style={{ background: selectedTileDef.groupColor }}>
                <div>
                  <small>
                    Ô #{selectedTileDef.index}
                    {selectedTileDef.group ? ` · ${GROUP_LABELS[selectedTileDef.group]}` : ''}
                  </small>
                  <h3>{selectedTileDef.name}</h3>
                  <small>{selectedTileDef.subtitle}</small>
                </div>
                <button
                  type="button"
                  className="mono-icon-close"
                  aria-label="Đóng sổ đỏ"
                  onClick={() => setSelectedTileIdx(null)}
                >
                  <X size={16} />
                </button>
              </div>

              <div className="mono-deed-body">
                <div className="mono-deed-meta">
                  {selectedTileDef.price > 0 && <span>Giá: {formatVnd(selectedTileDef.price)}</span>}
                  {info.owner ? (
                    <span>Chủ: {ownerSeat?.displayName ?? info.owner}</span>
                  ) : isBuyableTile(selectedTileDef) ? (
                    <span>Chưa có chủ</span>
                  ) : null}
                  {info.isMortgaged && <span style={{ color: '#b91c1c' }}>Đang thế chấp</span>}
                </div>

                {selectedTileDef.type === 'PROPERTY' && (
                  <table className="mono-rent-table">
                    <tbody>
                      <tr className={info.level === 0 && !info.hasMonopoly ? 'is-current' : ''}>
                        <td>Thuê đất trống</td>
                        <td>{formatVnd(selectedTileDef.rents[0])}</td>
                      </tr>
                      <tr className={info.level === 0 && info.hasMonopoly ? 'is-current' : ''}>
                        <td>Thuê khi đủ bộ màu (×2)</td>
                        <td>{formatVnd(selectedTileDef.rents[0] * 2)}</td>
                      </tr>
                      {[1, 2, 3, 4].map((h) => (
                        <tr key={h} className={info.level === h ? 'is-current' : ''}>
                          <td>{h} nhà phố</td>
                          <td>{formatVnd(selectedTileDef.rents[h])}</td>
                        </tr>
                      ))}
                      <tr className={info.level === 5 ? 'is-current' : ''}>
                        <td>1 Khách sạn</td>
                        <td>{formatVnd(selectedTileDef.rents[5])}</td>
                      </tr>
                      <tr>
                        <td>Chi phí xây mỗi cấp</td>
                        <td>{formatVnd(selectedTileDef.houseCost)}</td>
                      </tr>
                    </tbody>
                  </table>
                )}

                {selectedTileDef.type === 'RAILROAD' && (
                  <table className="mono-rent-table">
                    <tbody>
                      {[1, 2, 3, 4].map((cnt) => (
                        <tr key={cnt}>
                          <td>Sở hữu {cnt} nhà ga</td>
                          <td>{formatVnd(selectedTileDef.rents[cnt - 1])}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}

                {selectedTileDef.type === 'UTILITY' && (
                  <p style={{ fontSize: 13, margin: 0, lineHeight: 1.5 }}>
                    Sở hữu 1 tiện ích: <strong>4 × tổng xúc xắc</strong>.<br />
                    Sở hữu cả 2 tiện ích: <strong>10 × tổng xúc xắc</strong>.
                  </p>
                )}

                {info.isOwner && (
                  <div className="mono-deed-actions">
                    {selectedTileDef.type === 'PROPERTY' && (
                      <button
                        type="button"
                        className="mono-btn mono-btn--gold"
                        disabled={!info.canBuild}
                        onClick={() => onAction('BUILD_HOUSE', { tileIndex: selectedTileDef.index })}
                      >
                        {info.level === 4 ? 'Xây Khách sạn' : 'Xây nhà'} (-{selectedTileDef.houseCost})
                      </button>
                    )}
                    {selectedTileDef.type === 'PROPERTY' && info.level > 0 && (
                      <button
                        type="button"
                        className="mono-btn"
                        disabled={!info.canSell}
                        onClick={() => onAction('SELL_HOUSE', { tileIndex: selectedTileDef.index })}
                      >
                        Bán nhà (+{info.sellGain})
                      </button>
                    )}
                    {!info.isMortgaged ? (
                      <button
                        type="button"
                        className="mono-btn"
                        disabled={!info.canMortgage}
                        onClick={() => onAction('MORTGAGE', { tileIndex: selectedTileDef.index })}
                      >
                        Thế chấp (+{info.mortgageGain})
                      </button>
                    ) : (
                      <button
                        type="button"
                        className="mono-btn mono-btn--gold"
                        disabled={!info.canUnmortgage}
                        onClick={() => onAction('UNMORTGAGE', { tileIndex: selectedTileDef.index })}
                      >
                        Chuộc đất (-{info.unmortgageCost})
                      </button>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
}
