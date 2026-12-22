import type { PlayerSlot } from '../../engine/gameTypes';

export const LUDO_SLOTS = ['P1', 'P2', 'P3', 'P4'] as const;
export type LudoSlot = (typeof LUDO_SLOTS)[number];

export const LUDO_COLORS: Record<LudoSlot, string> = {
  P1: '#ef4444', // Đỏ
  P2: '#3b82f6', // Xanh dương
  P3: '#f59e0b', // Vàng
  P4: '#10b981', // Lục
};

export const LUDO_LIGHT_COLORS: Record<LudoSlot, string> = {
  P1: '#fca5a5',
  P2: '#93c5fd',
  P3: '#fde68a',
  P4: '#6ee7b7',
};

export const LUDO_TEAM_NAMES: Record<LudoSlot, string> = {
  P1: 'Đội Đỏ',
  P2: 'Đội Xanh',
  P3: 'Đội Vàng',
  P4: 'Đội Lục',
};

export const LUDO_START_OFFSETS: Record<LudoSlot, number> = {
  P1: 0,
  P2: 13,
  P3: 26,
  P4: 39,
};

export const LUDO_SAFE_CELLS = new Set<number>([0, 8, 13, 21, 26, 34, 39, 47]);
export const LUDO_YARD = -1;
export const LUDO_HOME_ENTRY = 50;
export const LUDO_FINISH = 56;

export type LudoPhase = 'ROLL' | 'MOVE' | 'FINISHED';
export type LudoBotSpeed = 'RELAXED' | 'NORMAL' | 'FAST';

export type LudoPlayerState = {
  pawns: number[];
  finishedCount: number;
  eliminated: boolean;
  startOffset: number;
};

export type LudoLastRoll = {
  seq: number;
  actor: LudoSlot;
  die: number;
};

export type LudoLastMove = {
  seq: number;
  actor: LudoSlot;
  pawnIndex: number;
  from: number;
  to: number;
  die: number;
  entered: boolean;
  captured: boolean;
  finished: boolean;
  globalFrom: number;
  globalTo: number;
  capturedList: Array<{ slot: LudoSlot; pawnIndex: number; fromGlobal: number }>;
};

export type LudoPublicState = {
  phase: LudoPhase;
  currentTurn: LudoSlot | null;
  turnOrder: LudoSlot[];
  currentDie: number | null;
  consecutiveSixes: number;
  movablePawns: number[];
  pawnsToWin: number;
  botSpeed: LudoBotSpeed;
  players: Record<LudoSlot, LudoPlayerState>;
  lastRoll: LudoLastRoll | null;
  lastMove: LudoLastMove | null;
  logs: string[];
};

function asLudoSlot(v: unknown): LudoSlot | null {
  return LUDO_SLOTS.includes(v as LudoSlot) ? (v as LudoSlot) : null;
}

export function isLudoSlot(v: PlayerSlot | null | undefined): v is LudoSlot {
  return Boolean(v && LUDO_SLOTS.includes(v as LudoSlot));
}

export function parseLudoState(raw: Record<string, unknown>): LudoPublicState | null {
  if (!raw || typeof raw !== 'object') return null;
  const phaseRaw = raw.phase;
  const phase: LudoPhase = phaseRaw === 'MOVE' || phaseRaw === 'FINISHED' ? phaseRaw : 'ROLL';
  const botSpeedRaw = raw.botSpeed;
  const botSpeed: LudoBotSpeed = botSpeedRaw === 'RELAXED' || botSpeedRaw === 'FAST' ? botSpeedRaw : 'NORMAL';

  const turnOrderRaw = Array.isArray(raw.turnOrder) ? raw.turnOrder : [];
  const parsedOrder = turnOrderRaw.map(asLudoSlot).filter((s): s is LudoSlot => s !== null);
  const turnOrder: LudoSlot[] = parsedOrder.length >= 2 ? parsedOrder : ['P1', 'P2', 'P3', 'P4'];

  const playersRaw = (raw.players && typeof raw.players === 'object' ? raw.players : {}) as Record<string, unknown>;
  const makePlayer = (slot: LudoSlot): LudoPlayerState => {
    const p = (playersRaw[slot] && typeof playersRaw[slot] === 'object' ? playersRaw[slot] : {}) as Record<string, unknown>;
    const pawnsArr = Array.isArray(p.pawns) ? p.pawns : [-1, -1, -1, -1];
    return {
      pawns: Array.from({ length: 4 }, (_, i) => (typeof pawnsArr[i] === 'number' ? (pawnsArr[i] as number) : -1)),
      finishedCount: typeof p.finishedCount === 'number' ? p.finishedCount : 0,
      eliminated: Boolean(p.eliminated),
      startOffset: typeof p.startOffset === 'number' ? p.startOffset : LUDO_START_OFFSETS[slot],
    };
  };

  let lastRoll: LudoLastRoll | null = null;
  if (raw.lastRoll && typeof raw.lastRoll === 'object') {
    const r = raw.lastRoll as Record<string, unknown>;
    lastRoll = {
      seq: typeof r.seq === 'number' ? r.seq : 0,
      actor: asLudoSlot(r.actor) ?? 'P1',
      die: typeof r.die === 'number' ? r.die : 1,
    };
  }

  let lastMove: LudoLastMove | null = null;
  if (raw.lastMove && typeof raw.lastMove === 'object') {
    const m = raw.lastMove as Record<string, unknown>;
    const capRaw = Array.isArray(m.capturedList) ? m.capturedList : [];
    lastMove = {
      seq: typeof m.seq === 'number' ? m.seq : 0,
      actor: asLudoSlot(m.actor) ?? 'P1',
      pawnIndex: typeof m.pawnIndex === 'number' ? m.pawnIndex : 0,
      from: typeof m.from === 'number' ? m.from : -1,
      to: typeof m.to === 'number' ? m.to : 0,
      die: typeof m.die === 'number' ? m.die : 1,
      entered: Boolean(m.entered),
      captured: Boolean(m.captured),
      finished: Boolean(m.finished),
      globalFrom: typeof m.globalFrom === 'number' ? m.globalFrom : -1,
      globalTo: typeof m.globalTo === 'number' ? m.globalTo : -1,
      capturedList: capRaw
        .filter((c): c is Record<string, unknown> => Boolean(c && typeof c === 'object'))
        .map((c) => ({
          slot: asLudoSlot(c.slot) ?? 'P1',
          pawnIndex: typeof c.pawnIndex === 'number' ? c.pawnIndex : 0,
          fromGlobal: typeof c.fromGlobal === 'number' ? c.fromGlobal : -1,
        })),
    };
  }

  return {
    phase,
    currentTurn: asLudoSlot(raw.currentTurn),
    turnOrder,
    currentDie: typeof raw.currentDie === 'number' ? raw.currentDie : null,
    consecutiveSixes: typeof raw.consecutiveSixes === 'number' ? raw.consecutiveSixes : 0,
    movablePawns: Array.isArray(raw.movablePawns)
      ? raw.movablePawns.filter((n): n is number => typeof n === 'number')
      : [],
    pawnsToWin: typeof raw.pawnsToWin === 'number' ? raw.pawnsToWin : 4,
    botSpeed,
    players: {
      P1: makePlayer('P1'),
      P2: makePlayer('P2'),
      P3: makePlayer('P3'),
      P4: makePlayer('P4'),
    },
    lastRoll,
    lastMove,
    logs: Array.isArray(raw.logs) ? raw.logs.filter((s): s is string => typeof s === 'string') : [],
  };
}

// 15x15 classic Ludo grid (row, col) mapped to 3D world (x, z)
export const LUDO_CELL_SIZE = 0.72;

export function gridToWorld(row: number, col: number): { x: number; z: number } {
  return {
    x: (col - 7) * LUDO_CELL_SIZE,
    z: (row - 7) * LUDO_CELL_SIZE,
  };
}

// 52 shared track coordinates starting from P1 (Red) entry cell going clockwise
export const LUDO_TRACK_GRID: Array<[number, number]> = [
  // P1 side (Red starts at index 0 -> row 13, col 6 going up)
  [13, 6], [12, 6], [11, 6], [10, 6], [9, 6],
  [8, 5], [8, 4], [8, 3], [8, 2], [8, 1], [8, 0],
  [7, 0],
  // P2 side (Blue starts at index 13 -> row 6, col 1 going right)
  [6, 0], [6, 1], [6, 2], [6, 3], [6, 4], [6, 5],
  [5, 6], [4, 6], [3, 6], [2, 6], [1, 6], [0, 6],
  [0, 7],
  // P3 side (Yellow starts at index 26 -> row 1, col 8 going down)
  [0, 8], [1, 8], [2, 8], [3, 8], [4, 8], [5, 8],
  [6, 9], [6, 10], [6, 11], [6, 12], [6, 13], [6, 14],
  [7, 14],
  // P4 side (Green starts at index 39 -> row 8, col 13 going left)
  [8, 14], [8, 13], [8, 12], [8, 11], [8, 10], [8, 9],
  [9, 8], [10, 8], [11, 8], [12, 8], [13, 8], [14, 8],
  [14, 7], [14, 6],
];

// Wait: verify track length = 52! Let's fix P2 offset cleanly:
// Count above: 5 + 6 + 1 = 12 -> [6, 0] is index 12, [6, 1] is index 13! EXACT!
// Count to index 25: + 6 + 6 + 1 = 25 -> [0, 8] is 25, [1, 8] is 26! EXACT!
// Count to index 38: + 6 + 6 + 1 = 38 -> [8, 14] is 38, [8, 13] is 39! EXACT!
// Remaining: 39..51 = 13 cells ([8,13]..[14,6])! Total = 52 cells!

export const LUDO_HOME_GRID: Record<LudoSlot, Array<[number, number]>> = {
  P1: [[13, 7], [12, 7], [11, 7], [10, 7], [9, 7]],
  P2: [[7, 1], [7, 2], [7, 3], [7, 4], [7, 5]],
  P3: [[1, 7], [2, 7], [3, 7], [4, 7], [5, 7]],
  P4: [[7, 13], [7, 12], [7, 11], [7, 10], [7, 9]],
};

export const LUDO_YARD_PADS: Record<LudoSlot, Array<[number, number]>> = {
  P1: [[10.5, 1.5], [10.5, 3.5], [12.5, 1.5], [12.5, 3.5]],
  P2: [[1.5, 1.5], [1.5, 3.5], [3.5, 1.5], [3.5, 3.5]],
  P3: [[1.5, 10.5], [1.5, 12.5], [3.5, 10.5], [3.5, 12.5]],
  P4: [[10.5, 10.5], [10.5, 12.5], [12.5, 10.5], [12.5, 12.5]],
};

export const LUDO_CAPTAIN_SPOTS: Record<LudoSlot, [number, number]> = {
  P1: [11.5, -1.2],
  P2: [2.5, -1.2],
  P3: [2.5, 15.2],
  P4: [11.5, 15.2],
};

export const LUDO_FINISH_OFFSET: Record<LudoSlot, [number, number]> = {
  P1: [7.55, 7],
  P2: [7, 6.45],
  P3: [6.45, 7],
  P4: [7, 7.55],
};

export function pawnGridCoord(slot: LudoSlot, pawnIndex: number, progress: number): [number, number] {
  if (progress <= LUDO_YARD) {
    return LUDO_YARD_PADS[slot][pawnIndex] ?? [11.5, 2.5];
  }
  if (progress <= LUDO_HOME_ENTRY) {
    const g = (LUDO_START_OFFSETS[slot] + progress) % 52;
    return LUDO_TRACK_GRID[g] ?? [7, 7];
  }
  if (progress < LUDO_FINISH) {
    const step = Math.min(4, Math.max(0, progress - 51));
    return LUDO_HOME_GRID[slot][step];
  }
  const [r, c] = LUDO_FINISH_OFFSET[slot];
  const jitter = (pawnIndex - 1.5) * 0.22;
  return slot === 'P1' || slot === 'P3' ? [r, c + jitter] : [r + jitter, c];
}
