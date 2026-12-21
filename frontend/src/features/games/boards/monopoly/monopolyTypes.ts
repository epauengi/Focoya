import { MONOPOLY_SLOTS, type MonopolySlot } from '../../engine/gameTypes';

export const PLAYER_COLORS: Record<MonopolySlot, string> = {
  P1: '#2563EB',
  P2: '#E11D48',
  P3: '#059669',
  P4: '#7C3AED',
};

export const PLAYER_HALO_COLORS: Record<MonopolySlot, string> = {
  P1: '#60A5FA',
  P2: '#FDA4AF',
  P3: '#6EE7B7',
  P4: '#C4B5FD',
};

export type MonopolyTileType =
  | 'GO'
  | 'PROPERTY'
  | 'RAILROAD'
  | 'UTILITY'
  | 'CHANCE'
  | 'COMMUNITY_CHEST'
  | 'TAX'
  | 'JAIL'
  | 'FREE_PARKING'
  | 'GO_TO_JAIL';

export type MonopolyPhase = 'ROLL' | 'BUY_DECISION' | 'MANAGE' | 'DEBT' | 'FINISHED';

export type MonopolyBotSpeed = 'RELAXED' | 'NORMAL' | 'FAST';

export const BOT_SPEED_OPTIONS: Array<{ value: MonopolyBotSpeed; label: string; shortLabel: string }> = [
  { value: 'RELAXED', label: 'Chậm rãi', shortLabel: 'Chậm' },
  { value: 'NORMAL', label: 'Chuẩn', shortLabel: 'Chuẩn' },
  { value: 'FAST', label: 'Nhanh', shortLabel: 'Nhanh' },
];

export type MonopolyGameEvent = {
  seq: number;
  kind: string;
  actor: MonopolySlot | null;
  target: MonopolySlot | null;
  tileIndex: number | null;
  amount: number | null;
  headline: string;
  detail: string;
};

export type MonopolyTileDef = {
  index: number;
  name: string;
  subtitle: string;
  type: MonopolyTileType;
  group: string | null;
  groupColor: string;
  price: number;
  houseCost: number;
  rents: number[];
};

export type MonopolyPlayerState = {
  cash: number;
  position: number;
  inJail: boolean;
  jailTurns: number;
  jailCards: number;
  netWorth: number;
  ownedCount: number;
  eliminated: boolean;
};

export type MonopolyLastMove = {
  seq: number;
  actor: MonopolySlot;
  from: number;
  to: number;
  passedGo: boolean;
  dice: [number, number];
  isDoubles: boolean;
  sentToJail: boolean;
  reason: string;
};

export type MonopolyCardView = {
  seq: number;
  id: string;
  deck: 'CHANCE' | 'COMMUNITY_CHEST';
  title: string;
  description: string;
  actor: MonopolySlot;
};

export type MonopolyLogEntry = {
  seq: number;
  actor: MonopolySlot | null;
  text: string;
  tone: 'info' | 'good' | 'warn';
};

export type MonopolyPublicState = {
  phase: MonopolyPhase;
  round: number;
  maxRounds: number;
  botSpeed: MonopolyBotSpeed;
  turnCount: number;
  turnOrder: MonopolySlot[];
  dice: [number, number];
  doublesCount: number;
  extraRollPending: boolean;
  rollSeq: number;
  pendingTile: number | null;
  players: Record<MonopolySlot, MonopolyPlayerState>;
  owners: Array<MonopolySlot | null>;
  houses: number[];
  mortgaged: boolean[];
  lastMove: MonopolyLastMove | null;
  lastCard: MonopolyCardView | null;
  lastEvent: MonopolyGameEvent | null;
  events: MonopolyGameEvent[];
  logs: MonopolyLogEntry[];
};

export const GROUP_COLORS: Record<string, string> = {
  brown: '#8D5B3E',
  sky: '#2E8BC0',
  coral: '#D95D75',
  amber: '#D9822B',
  vermilion: '#C93B3B',
  gold: '#C99B23',
  jade: '#1E8264',
  indigo: '#2E4380',
  railroad: '#334155',
  utility: '#0F766E',
};

export const GROUP_LABELS: Record<string, string> = {
  brown: 'Tây Nam Bộ',
  sky: 'Đông – Tây Bắc',
  coral: 'Di Sản Miền Trung',
  amber: 'Tây Nguyên & Duyên Hải',
  vermilion: 'Biển Đảo Phương Nam',
  gold: 'Kỳ Quan Vịnh & Cầu',
  jade: 'Trung Tâm Đô Thị',
  indigo: 'Biểu Tượng Việt Nam',
  railroad: 'Đường Sắt Bắc Nam',
  utility: 'Hạ Tầng Công Ích',
};

export const VIETNAM_TILES: MonopolyTileDef[] = [
  { index: 0, name: 'Xuất Phát', subtitle: '+200 Tr khi qua', type: 'GO', group: null, groupColor: '#D49B35', price: 0, houseCost: 0, rents: [] },
  { index: 1, name: 'Cần Thơ', subtitle: 'Chợ Nổi Cái Răng', type: 'PROPERTY', group: 'brown', groupColor: GROUP_COLORS.brown, price: 60, houseCost: 50, rents: [2, 10, 30, 90, 160, 250] },
  { index: 2, name: 'Khí Vận', subtitle: 'Rút thẻ Khí Vận', type: 'COMMUNITY_CHEST', group: null, groupColor: '#0F766E', price: 0, houseCost: 0, rents: [] },
  { index: 3, name: 'Cà Mau', subtitle: 'Đất Mũi', type: 'PROPERTY', group: 'brown', groupColor: GROUP_COLORS.brown, price: 60, houseCost: 50, rents: [4, 20, 60, 180, 320, 450] },
  { index: 4, name: 'Thuế Thu Nhập', subtitle: 'Nộp 200 Tr', type: 'TAX', group: null, groupColor: '#B45309', price: 200, houseCost: 0, rents: [] },
  { index: 5, name: 'Ga Hà Nội', subtitle: 'Đường Sắt Bắc Nam', type: 'RAILROAD', group: 'railroad', groupColor: GROUP_COLORS.railroad, price: 200, houseCost: 0, rents: [25, 50, 100, 200] },
  { index: 6, name: 'Ninh Bình', subtitle: 'Tràng An', type: 'PROPERTY', group: 'sky', groupColor: GROUP_COLORS.sky, price: 100, houseCost: 50, rents: [6, 30, 90, 270, 400, 550] },
  { index: 7, name: 'Cơ Hội', subtitle: 'Rút thẻ Cơ Hội', type: 'CHANCE', group: null, groupColor: '#C2410C', price: 0, houseCost: 0, rents: [] },
  { index: 8, name: 'Sa Pa', subtitle: 'Đỉnh Fansipan', type: 'PROPERTY', group: 'sky', groupColor: GROUP_COLORS.sky, price: 100, houseCost: 50, rents: [6, 30, 90, 270, 400, 550] },
  { index: 9, name: 'Hà Giang', subtitle: 'Mã Pí Lèng', type: 'PROPERTY', group: 'sky', groupColor: GROUP_COLORS.sky, price: 120, houseCost: 50, rents: [8, 40, 100, 300, 450, 600] },
  { index: 10, name: 'Trại Tạm Giam', subtitle: 'Thăm nuôi / Tạm giam', type: 'JAIL', group: null, groupColor: '#475569', price: 0, houseCost: 0, rents: [] },
  { index: 11, name: 'Huế', subtitle: 'Đại Nội Kinh Thành', type: 'PROPERTY', group: 'coral', groupColor: GROUP_COLORS.coral, price: 140, houseCost: 100, rents: [10, 50, 150, 450, 625, 750] },
  { index: 12, name: 'Điện Lực EVN', subtitle: 'Hạ tầng năng lượng', type: 'UTILITY', group: 'utility', groupColor: GROUP_COLORS.utility, price: 150, houseCost: 0, rents: [4, 10] },
  { index: 13, name: 'Quảng Bình', subtitle: 'Hang Sơn Đoòng', type: 'PROPERTY', group: 'coral', groupColor: GROUP_COLORS.coral, price: 140, houseCost: 100, rents: [10, 50, 150, 450, 625, 750] },
  { index: 14, name: 'Hội An', subtitle: 'Phố Cổ Đèn Lồng', type: 'PROPERTY', group: 'coral', groupColor: GROUP_COLORS.coral, price: 160, houseCost: 100, rents: [12, 60, 180, 500, 700, 900] },
  { index: 15, name: 'Ga Huế', subtitle: 'Đường Sắt Bắc Nam', type: 'RAILROAD', group: 'railroad', groupColor: GROUP_COLORS.railroad, price: 200, houseCost: 0, rents: [25, 50, 100, 200] },
  { index: 16, name: 'Đà Lạt', subtitle: 'Hồ Xuân Hương', type: 'PROPERTY', group: 'amber', groupColor: GROUP_COLORS.amber, price: 180, houseCost: 100, rents: [14, 70, 200, 550, 750, 950] },
  { index: 17, name: 'Khí Vận', subtitle: 'Rút thẻ Khí Vận', type: 'COMMUNITY_CHEST', group: null, groupColor: '#0F766E', price: 0, houseCost: 0, rents: [] },
  { index: 18, name: 'Buôn Ma Thuột', subtitle: 'Thủ Phủ Cà Phê', type: 'PROPERTY', group: 'amber', groupColor: GROUP_COLORS.amber, price: 180, houseCost: 100, rents: [14, 70, 200, 550, 750, 950] },
  { index: 19, name: 'Quy Nhơn', subtitle: 'Eo Gió', type: 'PROPERTY', group: 'amber', groupColor: GROUP_COLORS.amber, price: 200, houseCost: 100, rents: [16, 80, 220, 600, 800, 1000] },
  { index: 20, name: 'Trạm Dừng Chân', subtitle: 'Nghỉ ngơi miễn phí', type: 'FREE_PARKING', group: null, groupColor: '#059669', price: 0, houseCost: 0, rents: [] },
  { index: 21, name: 'Nha Trang', subtitle: 'Vịnh Ngọc', type: 'PROPERTY', group: 'vermilion', groupColor: GROUP_COLORS.vermilion, price: 220, houseCost: 150, rents: [18, 90, 250, 700, 875, 1050] },
  { index: 22, name: 'Cơ Hội', subtitle: 'Rút thẻ Cơ Hội', type: 'CHANCE', group: null, groupColor: '#C2410C', price: 0, houseCost: 0, rents: [] },
  { index: 23, name: 'Vũng Tàu', subtitle: 'Mũi Nghinh Phong', type: 'PROPERTY', group: 'vermilion', groupColor: GROUP_COLORS.vermilion, price: 220, houseCost: 150, rents: [18, 90, 250, 700, 875, 1050] },
  { index: 24, name: 'Phú Quốc', subtitle: 'Đảo Ngọc', type: 'PROPERTY', group: 'vermilion', groupColor: GROUP_COLORS.vermilion, price: 240, houseCost: 150, rents: [20, 100, 300, 750, 925, 1100] },
  { index: 25, name: 'Ga Đà Nẵng', subtitle: 'Đường Sắt Bắc Nam', type: 'RAILROAD', group: 'railroad', groupColor: GROUP_COLORS.railroad, price: 200, houseCost: 0, rents: [25, 50, 100, 200] },
  { index: 26, name: 'Đà Nẵng', subtitle: 'Cầu Rồng', type: 'PROPERTY', group: 'gold', groupColor: GROUP_COLORS.gold, price: 260, houseCost: 150, rents: [22, 110, 330, 800, 975, 1150] },
  { index: 27, name: 'Hải Phòng', subtitle: 'Đảo Cát Bà', type: 'PROPERTY', group: 'gold', groupColor: GROUP_COLORS.gold, price: 260, houseCost: 150, rents: [22, 110, 330, 800, 975, 1150] },
  { index: 28, name: 'Cấp Nước Sạch', subtitle: 'Hạ tầng đô thị', type: 'UTILITY', group: 'utility', groupColor: GROUP_COLORS.utility, price: 150, houseCost: 0, rents: [4, 10] },
  { index: 29, name: 'Hạ Long', subtitle: 'Vịnh Kỳ Quan', type: 'PROPERTY', group: 'gold', groupColor: GROUP_COLORS.gold, price: 280, houseCost: 150, rents: [24, 120, 360, 850, 1025, 1200] },
  { index: 30, name: 'Vào Tù', subtitle: 'Đi thẳng tới ô 10', type: 'GO_TO_JAIL', group: null, groupColor: '#DC2626', price: 0, houseCost: 0, rents: [] },
  { index: 31, name: 'Phố Cổ Hà Nội', subtitle: '36 Phố Phường', type: 'PROPERTY', group: 'jade', groupColor: GROUP_COLORS.jade, price: 300, houseCost: 200, rents: [26, 130, 390, 900, 1100, 1275] },
  { index: 32, name: 'Hồ Tây', subtitle: 'Chùa Trấn Quốc', type: 'PROPERTY', group: 'jade', groupColor: GROUP_COLORS.jade, price: 300, houseCost: 200, rents: [26, 130, 390, 900, 1100, 1275] },
  { index: 33, name: 'Khí Vận', subtitle: 'Rút thẻ Khí Vận', type: 'COMMUNITY_CHEST', group: null, groupColor: '#0F766E', price: 0, houseCost: 0, rents: [] },
  { index: 34, name: 'Bến Thành', subtitle: 'Quận 1 Sài Gòn', type: 'PROPERTY', group: 'jade', groupColor: GROUP_COLORS.jade, price: 320, houseCost: 200, rents: [28, 150, 450, 1000, 1200, 1400] },
  { index: 35, name: 'Ga Sài Gòn', subtitle: 'Đường Sắt Bắc Nam', type: 'RAILROAD', group: 'railroad', groupColor: GROUP_COLORS.railroad, price: 200, houseCost: 0, rents: [25, 50, 100, 200] },
  { index: 36, name: 'Cơ Hội', subtitle: 'Rút thẻ Cơ Hội', type: 'CHANCE', group: null, groupColor: '#C2410C', price: 0, houseCost: 0, rents: [] },
  { index: 37, name: 'Hồ Hoàn Kiếm', subtitle: 'Tháp Rùa Hà Nội', type: 'PROPERTY', group: 'indigo', groupColor: GROUP_COLORS.indigo, price: 350, houseCost: 200, rents: [35, 175, 500, 1100, 1300, 1500] },
  { index: 38, name: 'Thuế Xa Xỉ', subtitle: 'Nộp 100 Tr', type: 'TAX', group: null, groupColor: '#B45309', price: 100, houseCost: 0, rents: [] },
  { index: 39, name: 'Landmark 81', subtitle: 'TP. Hồ Chí Minh', type: 'PROPERTY', group: 'indigo', groupColor: GROUP_COLORS.indigo, price: 400, houseCost: 200, rents: [50, 200, 600, 1400, 1700, 2000] },
];

export const BOARD_HALF = 7.2;
export const CORNER_SIZE = 2.1;
export const EDGE_COUNT = 9;
export const INNER_SPAN = (BOARD_HALF - CORNER_SIZE) * 2; // 10.2
export const EDGE_WIDTH = INNER_SPAN / EDGE_COUNT; // ~1.1333
export const EDGE_DEPTH = CORNER_SIZE; // 2.1
export const BOARD_TOP_Y = 0.28;

export type TileTransform = {
  x: number;
  z: number;
  rotY: number;
  isCorner: boolean;
  width: number;
  depth: number;
  side: 'corner' | 'bottom' | 'left' | 'top' | 'right';
};

export function getTileTransform(index: number): TileTransform {
  const i = ((index % 40) + 40) % 40;
  const cornerCenter = BOARD_HALF - CORNER_SIZE / 2; // 6.15

  if (i === 0) {
    return { x: cornerCenter, z: cornerCenter, rotY: 0, isCorner: true, width: CORNER_SIZE, depth: CORNER_SIZE, side: 'corner' };
  }
  if (i === 10) {
    return { x: -cornerCenter, z: cornerCenter, rotY: 0, isCorner: true, width: CORNER_SIZE, depth: CORNER_SIZE, side: 'corner' };
  }
  if (i === 20) {
    return { x: -cornerCenter, z: -cornerCenter, rotY: 0, isCorner: true, width: CORNER_SIZE, depth: CORNER_SIZE, side: 'corner' };
  }
  if (i === 30) {
    return { x: cornerCenter, z: -cornerCenter, rotY: 0, isCorner: true, width: CORNER_SIZE, depth: CORNER_SIZE, side: 'corner' };
  }

  // Bottom row: 1..9 moving right -> left (x decreasing), color band faces inward (-Z)
  if (i >= 1 && i <= 9) {
    const offset = i - 1;
    const x = INNER_SPAN / 2 - EDGE_WIDTH / 2 - offset * EDGE_WIDTH;
    return { x, z: cornerCenter, rotY: 0, isCorner: false, width: EDGE_WIDTH, depth: EDGE_DEPTH, side: 'bottom' };
  }
  // Left column: 11..19 moving bottom -> top (z decreasing), color band faces inward (+X)
  if (i >= 11 && i <= 19) {
    const offset = i - 11;
    const z = INNER_SPAN / 2 - EDGE_WIDTH / 2 - offset * EDGE_WIDTH;
    return { x: -cornerCenter, z, rotY: -Math.PI / 2, isCorner: false, width: EDGE_WIDTH, depth: EDGE_DEPTH, side: 'left' };
  }
  // Top row: 21..29 moving left -> right (x increasing), color band faces inward (+Z)
  if (i >= 21 && i <= 29) {
    const offset = i - 21;
    const x = -INNER_SPAN / 2 + EDGE_WIDTH / 2 + offset * EDGE_WIDTH;
    return { x, z: -cornerCenter, rotY: Math.PI, isCorner: false, width: EDGE_WIDTH, depth: EDGE_DEPTH, side: 'top' };
  }
  // Right column: 31..39 moving top -> bottom (z increasing), color band faces inward (-X)
  const offset = i - 31;
  const z = -INNER_SPAN / 2 + EDGE_WIDTH / 2 + offset * EDGE_WIDTH;
  return { x: cornerCenter, z, rotY: Math.PI / 2, isCorner: false, width: EDGE_WIDTH, depth: EDGE_DEPTH, side: 'right' };
}

export function getPawnTravelYaw(tileIndex: number): number {
  const i = ((tileIndex % 40) + 40) % 40;
  if (i >= 0 && i < 10) return -Math.PI / 2; // walking left (-X)
  if (i >= 10 && i < 20) return Math.PI; // walking up (-Z)
  if (i >= 20 && i < 30) return Math.PI / 2; // walking right (+X)
  return 0; // walking down (+Z)
}

export function getPawnTargetPosition(
  tileIndex: number,
  slot: MonopolySlot,
  occupantsOnTile: MonopolySlot[],
  inJail: boolean,
): { x: number; z: number } {
  const tf = getTileTransform(tileIndex);
  const rank = Math.max(0, occupantsOnTile.indexOf(slot));
  const total = Math.max(1, occupantsOnTile.length);

  if (tileIndex === 10 && inJail) {
    // Neat 2x2 inside inner barred courtyard corner of Trại Tạm Giam
    const cols = [-0.24, 0.34];
    const rows = [-0.42, 0.04];
    return { x: tf.x + cols[rank % 2], z: tf.z + rows[Math.floor(rank / 2) % 2] };
  }

  if (total === 1) {
    if (tf.side === 'bottom' || tf.side === 'top') {
      return { x: tf.x, z: tf.z + (tf.side === 'bottom' ? 0.24 : -0.24) };
    }
    if (tf.side === 'left' || tf.side === 'right') {
      return { x: tf.x + (tf.side === 'left' ? -0.24 : 0.24), z: tf.z };
    }
    return { x: tf.x, z: tf.z + 0.1 };
  }

  if (total === 2) {
    const sideOffset = rank === 0 ? -0.32 : 0.32;
    if (tf.side === 'bottom' || tf.side === 'top') {
      return { x: tf.x + sideOffset, z: tf.z + (tf.side === 'bottom' ? 0.24 : -0.24) };
    }
    if (tf.side === 'left' || tf.side === 'right') {
      return { x: tf.x + (tf.side === 'left' ? -0.24 : 0.24), z: tf.z + sideOffset };
    }
    return { x: tf.x + sideOffset, z: tf.z + (rank === 0 ? 0.24 : -0.24) };
  }

  // 3 or 4 pawns: neat 2x2 grid oriented with the tile
  const col = rank % 2 === 0 ? -0.28 : 0.28;
  const row = Math.floor(rank / 2) === 0 ? -0.22 : 0.34;
  if (tf.side === 'bottom') {
    return { x: tf.x + col, z: tf.z + row };
  }
  if (tf.side === 'top') {
    return { x: tf.x + col, z: tf.z - row };
  }
  if (tf.side === 'left') {
    return { x: tf.x - row, z: tf.z + col };
  }
  if (tf.side === 'right') {
    return { x: tf.x + row, z: tf.z + col };
  }
  return { x: tf.x + col, z: tf.z + row * 0.9 };
}

export function formatVnd(amount: number): string {
  const sign = amount < 0 ? '-' : '';
  return `${sign}${Math.abs(Math.round(amount)).toLocaleString('vi-VN')} Tr`;
}

export function getGroupTileIndices(group: string | null): number[] {
  if (!group) return [];
  return VIETNAM_TILES.filter((t) => t.group === group).map((t) => t.index);
}

export function hasFullGroup(owners: Array<MonopolySlot | null>, slot: MonopolySlot, group: string | null): boolean {
  const indices = getGroupTileIndices(group);
  return indices.length > 0 && indices.every((idx) => owners[idx] === slot);
}

export function isBuyableTile(tile: MonopolyTileDef): boolean {
  return tile.type === 'PROPERTY' || tile.type === 'RAILROAD' || tile.type === 'UTILITY';
}

export const PROPERTY_GROUPS = ['brown', 'sky', 'coral', 'amber', 'vermilion', 'gold', 'jade', 'indigo'] as const;

export function getTileCurrentRent(tile: MonopolyTileDef, mono: MonopolyPublicState): number | null {
  const owner = mono.owners[tile.index];
  if (!owner || mono.mortgaged[tile.index]) return null;
  if (tile.type === 'RAILROAD') {
    const owned = getGroupTileIndices('railroad').filter((idx) => mono.owners[idx] === owner).length;
    return tile.rents[Math.min(Math.max(owned - 1, 0), tile.rents.length - 1)] ?? null;
  }
  if (tile.type === 'UTILITY') {
    const owned = getGroupTileIndices('utility').filter((idx) => mono.owners[idx] === owner).length;
    const sum = mono.dice[0] + mono.dice[1];
    return sum * (owned >= 2 ? 10 : 4);
  }
  if (tile.type === 'PROPERTY') {
    const level = mono.houses[tile.index];
    if (level > 0) return tile.rents[Math.min(level, tile.rents.length - 1)] ?? null;
    const full = hasFullGroup(mono.owners, owner, tile.group);
    return full ? tile.rents[0] * 2 : tile.rents[0];
  }
  return null;
}

export function getPlayerColorGroupCounts(mono: MonopolyPublicState, slot: MonopolySlot): Array<{
  group: string;
  color: string;
  owned: number;
  total: number;
  complete: boolean;
}> {
  const out: Array<{ group: string; color: string; owned: number; total: number; complete: boolean }> = [];
  for (const group of PROPERTY_GROUPS) {
    const indices = getGroupTileIndices(group);
    const owned = indices.filter((idx) => mono.owners[idx] === slot).length;
    if (owned > 0) {
      out.push({
        group,
        color: GROUP_COLORS[group],
        owned,
        total: indices.length,
        complete: owned === indices.length,
      });
    }
  }
  return out;
}

function parsePlayer(raw: unknown): MonopolyPlayerState {
  const d = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    cash: typeof d.cash === 'number' ? d.cash : 1500,
    position: typeof d.position === 'number' ? d.position : 0,
    inJail: Boolean(d.inJail),
    jailTurns: typeof d.jailTurns === 'number' ? d.jailTurns : 0,
    jailCards: typeof d.jailCards === 'number' ? d.jailCards : 0,
    netWorth: typeof d.netWorth === 'number' ? d.netWorth : 1500,
    ownedCount: typeof d.ownedCount === 'number' ? d.ownedCount : 0,
    eliminated: Boolean(d.eliminated),
  };
}

function asSlot(v: unknown): MonopolySlot | null {
  return MONOPOLY_SLOTS.includes(v as MonopolySlot) ? (v as MonopolySlot) : null;
}

export function parseMonopolyState(raw: Record<string, unknown>): MonopolyPublicState | null {
  if (!raw || typeof raw !== 'object') return null;
  const playersObj = (raw.players && typeof raw.players === 'object' ? raw.players : {}) as Record<string, unknown>;
  const diceRaw = Array.isArray(raw.dice) ? raw.dice : [1, 1];
  const d1 = typeof diceRaw[0] === 'number' ? diceRaw[0] : 1;
  const d2 = typeof diceRaw[1] === 'number' ? diceRaw[1] : 1;

  const ownersRaw = Array.isArray(raw.owners) ? raw.owners : [];
  const housesRaw = Array.isArray(raw.houses) ? raw.houses : [];
  const mortgagedRaw = Array.isArray(raw.mortgaged) ? raw.mortgaged : [];

  const owners: Array<MonopolySlot | null> = Array.from({ length: 40 }, (_, i) => asSlot(ownersRaw[i]));
  const houses: number[] = Array.from({ length: 40 }, (_, i) => (typeof housesRaw[i] === 'number' ? (housesRaw[i] as number) : 0));
  const mortgaged: boolean[] = Array.from({ length: 40 }, (_, i) => Boolean(mortgagedRaw[i]));

  const turnOrderRaw = Array.isArray(raw.turnOrder) ? raw.turnOrder : [];
  const parsedOrder = turnOrderRaw.map(asSlot).filter((s): s is MonopolySlot => s !== null);
  const turnOrder: MonopolySlot[] = parsedOrder.length >= 2
    ? parsedOrder
    : MONOPOLY_SLOTS.filter((s) => s in playersObj).length >= 2
      ? MONOPOLY_SLOTS.filter((s) => s in playersObj)
      : ['P1', 'P2'];

  let lastMove: MonopolyLastMove | null = null;
  if (raw.lastMove && typeof raw.lastMove === 'object') {
    const m = raw.lastMove as Record<string, unknown>;
    const md = Array.isArray(m.dice) ? m.dice : [1, 1];
    lastMove = {
      seq: typeof m.seq === 'number' ? m.seq : 0,
      actor: asSlot(m.actor) ?? 'P1',
      from: typeof m.from === 'number' ? m.from : 0,
      to: typeof m.to === 'number' ? m.to : 0,
      passedGo: Boolean(m.passedGo),
      dice: [typeof md[0] === 'number' ? md[0] : 1, typeof md[1] === 'number' ? md[1] : 1],
      isDoubles: Boolean(m.isDoubles),
      sentToJail: Boolean(m.sentToJail),
      reason: typeof m.reason === 'string' ? m.reason : '',
    };
  }

  let lastCard: MonopolyCardView | null = null;
  if (raw.lastCard && typeof raw.lastCard === 'object') {
    const c = raw.lastCard as Record<string, unknown>;
    lastCard = {
      seq: typeof c.seq === 'number' ? c.seq : 0,
      id: typeof c.id === 'string' ? c.id : '',
      deck: c.deck === 'COMMUNITY_CHEST' ? 'COMMUNITY_CHEST' : 'CHANCE',
      title: typeof c.title === 'string' ? c.title : '',
      description: typeof c.description === 'string' ? c.description : '',
      actor: asSlot(c.actor) ?? 'P1',
    };
  }

  const logsRaw = Array.isArray(raw.logs) ? raw.logs : [];
  const logs: MonopolyLogEntry[] = logsRaw
    .filter((entry): entry is Record<string, unknown> => Boolean(entry && typeof entry === 'object'))
    .map((entry) => ({
      seq: typeof entry.seq === 'number' ? entry.seq : 0,
      actor: asSlot(entry.actor),
      text: typeof entry.text === 'string' ? entry.text : '',
      tone: entry.tone === 'good' || entry.tone === 'warn' ? entry.tone : 'info',
    }));

  const parseEvent = (rawEvt: unknown): MonopolyGameEvent | null => {
    if (!rawEvt || typeof rawEvt !== 'object') return null;
    const e = rawEvt as Record<string, unknown>;
    return {
      seq: typeof e.seq === 'number' ? e.seq : 0,
      kind: typeof e.kind === 'string' ? e.kind : 'INFO',
      actor: asSlot(e.actor),
      target: asSlot(e.target),
      tileIndex: typeof e.tileIndex === 'number' ? e.tileIndex : null,
      amount: typeof e.amount === 'number' ? e.amount : null,
      headline: typeof e.headline === 'string' ? e.headline : '',
      detail: typeof e.detail === 'string' ? e.detail : '',
    };
  };

  const lastEvent = parseEvent(raw.lastEvent);
  const eventsRaw = Array.isArray(raw.events) ? raw.events : [];
  const events: MonopolyGameEvent[] = eventsRaw
    .map(parseEvent)
    .filter((e): e is MonopolyGameEvent => e !== null);

  const botSpeedRaw = raw.botSpeed;
  const botSpeed: MonopolyBotSpeed =
    botSpeedRaw === 'RELAXED' || botSpeedRaw === 'FAST' || botSpeedRaw === 'NORMAL'
      ? botSpeedRaw
      : 'NORMAL';

  const phaseRaw = raw.phase;
  const phase: MonopolyPhase =
    phaseRaw === 'BUY_DECISION' || phaseRaw === 'MANAGE' || phaseRaw === 'DEBT' || phaseRaw === 'FINISHED'
      ? phaseRaw
      : 'ROLL';

  return {
    phase,
    round: typeof raw.round === 'number' ? raw.round : 1,
    maxRounds: typeof raw.maxRounds === 'number' ? raw.maxRounds : 40,
    botSpeed,
    turnCount: typeof raw.turnCount === 'number' ? raw.turnCount : 0,
    turnOrder,
    dice: [d1, d2],
    doublesCount: typeof raw.doublesCount === 'number' ? raw.doublesCount : 0,
    extraRollPending: Boolean(raw.extraRollPending),
    rollSeq: typeof raw.rollSeq === 'number' ? raw.rollSeq : 0,
    pendingTile: typeof raw.pendingTile === 'number' ? raw.pendingTile : null,
    players: {
      P1: parsePlayer(playersObj.P1),
      P2: parsePlayer(playersObj.P2),
      P3: parsePlayer(playersObj.P3),
      P4: parsePlayer(playersObj.P4),
    },
    owners,
    houses,
    mortgaged,
    lastMove,
    lastCard,
    lastEvent,
    events,
    logs,
  };
}
