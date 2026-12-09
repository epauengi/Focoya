import { useEffect, useMemo, useState } from 'react';
import { Anchor, Crosshair, RotateCw, Shuffle } from 'lucide-react';
import type { GameBoardProps } from './boardTypes';

const SIZE = 10;
const EMPTY_SHOTS = Array.from({ length: SIZE }, () => Array<number>(SIZE).fill(0));
const COLS = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'J', 'K'];

type ShipSpec = { id: string; label: string; size: number };
type ShipPlacement = { id: string; row: number; col: number; horizontal: boolean; size: number };

const FLEET: ShipSpec[] = [
  { id: 'CARRIER', label: 'Hàng không mẫu hạm', size: 5 },
  { id: 'BATTLESHIP', label: 'Thiết giáp hạm', size: 4 },
  { id: 'CRUISER', label: 'Tuần dương hạm', size: 3 },
  { id: 'SUBMARINE', label: 'Tàu ngầm', size: 3 },
  { id: 'DESTROYER', label: 'Khu trục hạm', size: 2 },
];

function shipCells(ship: ShipPlacement): { r: number; c: number }[] {
  return Array.from({ length: ship.size }, (_, i) => ({
    r: ship.horizontal ? ship.row : ship.row + i,
    c: ship.horizontal ? ship.col + i : ship.col,
  }));
}

function canPlaceShip(ships: ShipPlacement[], candidate: ShipPlacement): boolean {
  const cells = shipCells(candidate);
  if (cells.some((p) => p.r < 0 || p.r >= SIZE || p.c < 0 || p.c >= SIZE)) {
    return false;
  }
  const occupied = new Set<string>();
  for (const s of ships) {
    if (s.id === candidate.id) continue;
    for (const p of shipCells(s)) {
      occupied.add(`${p.r},${p.c}`);
    }
  }
  return cells.every((p) => !occupied.has(`${p.r},${p.c}`));
}

function generateLocalRandomFleet(): ShipPlacement[] {
  const placed: ShipPlacement[] = [];
  for (const spec of FLEET) {
    for (let attempt = 0; attempt < 200; attempt++) {
      const horizontal = Math.random() >= 0.5;
      const row = Math.floor(Math.random() * SIZE);
      const col = Math.floor(Math.random() * SIZE);
      const candidate: ShipPlacement = { id: spec.id, row, col, horizontal, size: spec.size };
      if (canPlaceShip(placed, candidate)) {
        placed.push(candidate);
        break;
      }
    }
  }
  return placed;
}

export function BattleshipBoard({ gameState, mySlot, canAct, onAction }: GameBoardProps) {
  const state = gameState.state;
  const phase = typeof state.phase === 'string' ? state.phase : 'SETUP';
  const myReady = mySlot === 'P1' ? Boolean(state.p1Ready) : mySlot === 'P2' ? Boolean(state.p2Ready) : false;
  const oppReady = mySlot === 'P1' ? Boolean(state.p2Ready) : mySlot === 'P2' ? Boolean(state.p1Ready) : false;

  const [draftFleet, setDraftFleet] = useState<ShipPlacement[]>(() => generateLocalRandomFleet());
  const [selectedShipId, setSelectedShipId] = useState<string>(FLEET[0].id);
  const [horizontal, setHorizontal] = useState(true);
  const [hoverCell, setHoverCell] = useState<{ r: number; c: number } | null>(null);

  useEffect(() => {
    if (phase !== 'SETUP') return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'r' || e.key === 'R') {
        setHorizontal((h) => !h);
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [phase]);

  const myShipsServer = Array.isArray(state.myShips) ? (state.myShips as ShipPlacement[]) : [];
  const activeFleet = phase === 'SETUP' && !myReady ? draftFleet : myShipsServer;

  const myShipCellSet = useMemo(() => {
    const map = new Map<string, string>();
    for (const ship of activeFleet) {
      for (const p of shipCells(ship)) {
        map.set(`${p.r},${p.c}`, ship.id);
      }
    }
    return map;
  }, [activeFleet]);

  const selectedSpec = FLEET.find((f) => f.id === selectedShipId) ?? FLEET[0];
  const previewShip = useMemo<ShipPlacement | null>(
    () => (phase === 'SETUP' && !myReady && hoverCell
      ? { id: selectedSpec.id, row: hoverCell.r, col: hoverCell.c, horizontal, size: selectedSpec.size }
      : null),
    [phase, myReady, hoverCell, selectedSpec.id, selectedSpec.size, horizontal],
  );
  const previewValid = previewShip ? canPlaceShip(draftFleet, previewShip) : false;
  const previewCells = useMemo(() => {
    const set = new Set<string>();
    if (previewShip) {
      for (const p of shipCells(previewShip)) {
        if (p.r >= 0 && p.r < SIZE && p.c >= 0 && p.c < SIZE) {
          set.add(`${p.r},${p.c}`);
        }
      }
    }
    return set;
  }, [previewShip]);

  const shotsOnP1 = Array.isArray(state.shotsOnP1) ? (state.shotsOnP1 as number[][]) : EMPTY_SHOTS;
  const shotsOnP2 = Array.isArray(state.shotsOnP2) ? (state.shotsOnP2 as number[][]) : EMPTY_SHOTS;
  const myBoardShots = mySlot === 'P2' ? shotsOnP2 : shotsOnP1;
  const enemyBoardShots = mySlot === 'P2' ? shotsOnP1 : shotsOnP2;

  const enemySunkShips = useMemo(
    () => (mySlot === 'P2'
      ? (Array.isArray(state.sunkShipsOnP1) ? (state.sunkShipsOnP1 as ShipPlacement[]) : [])
      : (Array.isArray(state.sunkShipsOnP2) ? (state.sunkShipsOnP2 as ShipPlacement[]) : [])),
    [mySlot, state.sunkShipsOnP1, state.sunkShipsOnP2],
  );

  const enemySunkSet = useMemo(() => {
    const set = new Set<string>();
    for (const s of enemySunkShips) {
      for (const p of shipCells(s)) {
        set.add(`${p.r},${p.c}`);
      }
    }
    return set;
  }, [enemySunkShips]);

  if (phase === 'SETUP' && mySlot) {
    return (
      <div className="bs-setup-wrap">
        <div className="bs-setup-toolbar">
          <div className="bs-setup-status">
            <Anchor size={16} aria-hidden="true" />
            <span>
              {myReady
                ? oppReady
                  ? 'Đang bắt đầu hải chiến...'
                  : 'Bạn đã sẵn sàng. Đang chờ đối thủ dàn tàu...'
                : 'Chọn tàu bên dưới và đặt lên lưới (nhấn R để xoay).'}
            </span>
          </div>

          {!myReady && (
            <div className="bs-setup-btns">
              <button
                type="button"
                className="caro-ghost-btn"
                onClick={() => setHorizontal((h) => !h)}
              >
                <RotateCw size={15} aria-hidden="true" />
                <span>{horizontal ? 'Đang: Ngang (R)' : 'Đang: Dọc (R)'}</span>
              </button>
              <button
                type="button"
                className="caro-ghost-btn"
                onClick={() => setDraftFleet(generateLocalRandomFleet())}
              >
                <Shuffle size={15} aria-hidden="true" />
                <span>Xếp ngẫu nhiên</span>
              </button>
              <button
                type="button"
                className="caro-primary-btn"
                onClick={() => onAction('PLACE_FLEET', { ships: draftFleet })}
              >
                <span>Xác nhận đội hình</span>
              </button>
            </div>
          )}
        </div>

        <div className="bs-setup-body">
          {!myReady && (
            <div className="bs-ship-picker" role="group" aria-label="Chọn loại tàu">
              {FLEET.map((spec) => (
                <button
                  key={spec.id}
                  type="button"
                  className={`bs-ship-btn${selectedShipId === spec.id ? ' is-selected' : ''}`}
                  onClick={() => setSelectedShipId(spec.id)}
                >
                  <span>{spec.label}</span>
                  <div className="bs-ship-pips" aria-hidden="true">
                    {Array.from({ length: spec.size }, (_, idx) => (
                      <i key={idx} />
                    ))}
                  </div>
                </button>
              ))}
            </div>
          )}

          <div className="bs-grid-card">
            <h3>Hạm đội của bạn (10×10)</h3>
            <div className="bs-grid" role="grid" aria-label="Lưới đặt tàu của bạn">
              {Array.from({ length: SIZE }, (_, r) =>
                Array.from({ length: SIZE }, (_, c) => {
                  const key = `${r},${c}`;
                  const shipId = myShipCellSet.get(key);
                  const isPreview = previewCells.has(key);
                  return (
                    <button
                      key={key}
                      type="button"
                      className={`bs-cell${shipId ? ' is-ship' : ''}${shipId === selectedShipId ? ' is-selected-ship' : ''}${isPreview ? (previewValid ? ' is-preview-ok' : ' is-preview-bad') : ''}`}
                      disabled={myReady}
                      aria-label={`Ô ${COLS[c]}${r + 1}`}
                      onMouseEnter={() => setHoverCell({ r, c })}
                      onMouseLeave={() => setHoverCell(null)}
                      onClick={() => {
                        if (myReady) return;
                        const candidate: ShipPlacement = {
                          id: selectedSpec.id,
                          row: r,
                          col: c,
                          horizontal,
                          size: selectedSpec.size,
                        };
                        if (canPlaceShip(draftFleet, candidate)) {
                          setDraftFleet((prev) => prev.map((s) => (s.id === candidate.id ? candidate : s)));
                        }
                      }}
                    />
                  );
                }),
              )}
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="bs-battle-wrap">
      <div className="bs-grid-card">
        <h3>
          <Crosshair size={15} aria-hidden="true" />
          <span>Vùng biển đối thủ {canAct ? '(Chọn ô để bắn)' : ''}</span>
        </h3>
        <div className="bs-grid" role="grid" aria-label="Vùng biển đối thủ">
          {enemyBoardShots.map((rowValues, r) =>
            rowValues.map((shot, c) => {
              const key = `${r},${c}`;
              const isSunk = enemySunkSet.has(key);
              const playable = canAct && shot === 0 && Boolean(mySlot);
              return (
                <button
                  key={key}
                  type="button"
                  className={`bs-cell${playable ? ' is-targetable' : ''}${shot === 1 ? ' is-miss' : ''}${shot === 2 ? ' is-hit' : ''}${isSunk ? ' is-sunk' : ''}`}
                  disabled={!playable}
                  aria-label={`Mục tiêu ${COLS[c]}${r + 1}${shot === 2 ? ', trúng tàu' : shot === 1 ? ', trượt' : ''}`}
                  onClick={() => {
                    if (playable) onAction('FIRE', { row: r, col: c });
                  }}
                />
              );
            }),
          )}
        </div>
        <p className="bs-sunk-summary">
          Đã đánh chìm: {enemySunkShips.length}/5 tàu
        </p>
      </div>

      <div className="bs-grid-card bs-grid-card--fleet">
        <h3>
          <Anchor size={15} aria-hidden="true" />
          <span>{mySlot ? 'Hạm đội của bạn' : 'Vùng biển người chơi 1'}</span>
        </h3>
        <div className="bs-grid" role="grid" aria-label="Hạm đội của bạn">
          {myBoardShots.map((rowValues, r) =>
            rowValues.map((shot, c) => {
              const hasShip = myShipCellSet.has(`${r},${c}`);
              return (
                <div
                  key={`${r}-${c}`}
                  className={`bs-cell bs-cell--static${hasShip ? ' is-ship' : ''}${shot === 1 ? ' is-miss' : ''}${shot === 2 ? ' is-hit' : ''}`}
                />
              );
            }),
          )}
        </div>
      </div>
    </div>
  );
}
