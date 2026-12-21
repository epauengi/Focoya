import { ALL_PLAYER_SLOTS, type PlayerSlot } from '../../engine/gameTypes';

export type WerewolfPhase = 'NIGHT' | 'DAWN' | 'HUNTER_SHOT' | 'DAY_DISCUSS' | 'DAY_VOTE' | 'FINISHED';
export type WerewolfRole = 'WOLF' | 'SEER' | 'GUARD' | 'HUNTER' | 'VILLAGER';

export const WEREWOLF_ROLE_META: Record<WerewolfRole, { label: string; team: 'WOLF' | 'VILLAGE'; desc: string; color: string }> = {
  WOLF: {
    label: 'Ma Sói',
    team: 'WOLF',
    desc: 'Mỗi đêm chọn 1 dân làng để hạ gục. Thắng khi số Sói ≥ số Dân còn sống.',
    color: '#ef4444',
  },
  SEER: {
    label: 'Tiên Tri',
    team: 'VILLAGE',
    desc: 'Mỗi đêm soi danh tính bí mật của 1 người chơi.',
    color: '#8b5cf6',
  },
  GUARD: {
    label: 'Bảo Vệ',
    team: 'VILLAGE',
    desc: 'Mỗi đêm che chở 1 người (không trùng đêm trước).',
    color: '#06b6d4',
  },
  HUNTER: {
    label: 'Thợ Săn',
    team: 'VILLAGE',
    desc: 'Khi bị loại, được bắn 1 phát súng cuối kéo theo 1 người.',
    color: '#f59e0b',
  },
  VILLAGER: {
    label: 'Dân Làng',
    team: 'VILLAGE',
    desc: 'Quan sát, suy luận và bỏ phiếu tìm ra Ma Sói ẩn mình.',
    color: '#22c55e',
  },
};

export const WEREWOLF_QUICK_LINES = [
  'Đêm qua yên bình, cảm ơn Bảo Vệ!',
  'Mình nghi có Sói đang im lặng quan sát.',
  'Tiên Tri có tín hiệu gì cho cả làng không?',
  'Đừng vội vote nhầm người tốt nhé!',
];

export type WerewolfPlayerState = {
  alive: boolean;
  role: WerewolfRole | null;
  roleLabel: string | null;
};

export type WerewolfSpeech = {
  seq: number;
  slot: PlayerSlot;
  text: string;
  at: number;
};

export type WerewolfPublicState = {
  phase: WerewolfPhase;
  round: number;
  players: Partial<Record<PlayerSlot, WerewolfPlayerState>>;
  turnOrder: PlayerSlot[];
  myRole: WerewolfRole | null;
  myRoleLabel: string | null;
  myActionSubmitted: boolean;
  myVoted: boolean;
  myDiscussReady: boolean;
  nightReadyCount: number;
  aliveCount: number;
  hunterSlot: PlayerSlot | null;
  lastNightKilled: PlayerSlot | null;
  lastExecuted: PlayerSlot | null;
  winnerFaction: 'WOLF' | 'VILLAGE' | null;
  revealedRoles: Record<string, string> | null;
  dayVotes: Record<string, string>;
  wolfVotes: Record<string, string>;
  seerResults: Record<string, string>;
  lastGuardTarget: PlayerSlot | null;
  speeches: WerewolfSpeech[];
  logs: string[];
};

function asSlot(v: unknown): PlayerSlot | null {
  return ALL_PLAYER_SLOTS.includes(v as PlayerSlot) ? (v as PlayerSlot) : null;
}

export function parseWerewolfState(raw: Record<string, unknown>): WerewolfPublicState | null {
  if (!raw || typeof raw !== 'object') return null;
  const phaseRaw = raw.phase;
  const phase: WerewolfPhase =
    phaseRaw === 'DAWN' || phaseRaw === 'HUNTER_SHOT' || phaseRaw === 'DAY_DISCUSS' || phaseRaw === 'DAY_VOTE' || phaseRaw === 'FINISHED'
      ? phaseRaw
      : 'NIGHT';

  const turnOrderRaw = Array.isArray(raw.turnOrder) ? raw.turnOrder : [];
  const turnOrder = turnOrderRaw.map(asSlot).filter((s): s is PlayerSlot => s !== null);

  const playersRaw = (raw.players && typeof raw.players === 'object' ? raw.players : {}) as Record<string, unknown>;
  const players: Partial<Record<PlayerSlot, WerewolfPlayerState>> = {};
  for (const slot of ALL_PLAYER_SLOTS) {
    const p = playersRaw[slot];
    if (p && typeof p === 'object') {
      const obj = p as Record<string, unknown>;
      players[slot] = {
        alive: Boolean(obj.alive),
        role: typeof obj.role === 'string' ? (obj.role as WerewolfRole) : null,
        roleLabel: typeof obj.roleLabel === 'string' ? obj.roleLabel : null,
      };
    }
  }

  const strRecord = (v: unknown): Record<string, string> => {
    if (!v || typeof v !== 'object' || Array.isArray(v)) return {};
    const out: Record<string, string> = {};
    for (const [k, val] of Object.entries(v as Record<string, unknown>)) {
      if (typeof val === 'string') out[k] = val;
    }
    return out;
  };

  const speechesRaw = Array.isArray(raw.speeches) ? raw.speeches : [];
  const speeches: WerewolfSpeech[] = speechesRaw
    .filter((s): s is Record<string, unknown> => Boolean(s && typeof s === 'object'))
    .map((s) => ({
      seq: typeof s.seq === 'number' ? s.seq : 0,
      slot: asSlot(s.slot) ?? 'P1',
      text: typeof s.text === 'string' ? s.text : '',
      at: typeof s.at === 'number' ? s.at : 0,
    }));

  return {
    phase,
    round: typeof raw.round === 'number' ? raw.round : 1,
    players,
    turnOrder: turnOrder.length >= 4 ? turnOrder : ['P1', 'P2', 'P3', 'P4'],
    myRole: typeof raw.myRole === 'string' ? (raw.myRole as WerewolfRole) : null,
    myRoleLabel: typeof raw.myRoleLabel === 'string' ? raw.myRoleLabel : null,
    myActionSubmitted: Boolean(raw.myActionSubmitted),
    myVoted: Boolean(raw.myVoted),
    myDiscussReady: Boolean(raw.myDiscussReady),
    nightReadyCount: typeof raw.nightReadyCount === 'number' ? raw.nightReadyCount : 0,
    aliveCount: typeof raw.aliveCount === 'number' ? raw.aliveCount : 0,
    hunterSlot: asSlot(raw.hunterSlot),
    lastNightKilled: asSlot(raw.lastNightKilled),
    lastExecuted: asSlot(raw.lastExecuted),
    winnerFaction: raw.winnerFaction === 'WOLF' || raw.winnerFaction === 'VILLAGE' ? raw.winnerFaction : null,
    revealedRoles: raw.revealedRoles ? strRecord(raw.revealedRoles) : null,
    dayVotes: strRecord(raw.dayVotes),
    wolfVotes: strRecord(raw.wolfVotes),
    seerResults: strRecord(raw.seerResults),
    lastGuardTarget: asSlot(raw.lastGuardTarget),
    speeches,
    logs: Array.isArray(raw.logs) ? raw.logs.filter((s): s is string => typeof s === 'string') : [],
  };
}
