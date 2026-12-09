import type { GameCatalogEntry, GameType, GameWinReason } from './gameTypes';

export type GameCategory = 'Chiến thuật' | 'Tốc độ' | 'Trí nhớ & Suy luận';

export const GAME_CATEGORIES: readonly ('Tất cả' | GameCategory)[] = [
  'Tất cả',
  'Chiến thuật',
  'Tốc độ',
  'Trí nhớ & Suy luận',
];

export type GameMeta = {
  id: GameType;
  name: string;
  category: GameCategory;
  shortDescription: string;
  rulesSummary: string;
  mode: 'TURN_BASED' | 'SIMULTANEOUS';
  estimatedDuration: string;
  defaultTurnSeconds: number;
  allowedTurnSeconds: number[];
  p1Label: string;
  p2Label: string;
  p1Badge: string;
  p2Badge: string;
  defaultRoomName: string;
  accentColor: string;
};

export const STATIC_GAME_CATALOG: Record<GameType, GameMeta> = {
  gomoku: {
    id: 'gomoku',
    name: 'Cờ Caro 15×15',
    category: 'Chiến thuật',
    shortDescription: 'Xếp 5 quân liên tiếp trên bàn gỗ 15×15 với luật chặn 2 đầu hoặc tự do.',
    rulesSummary: 'Hai người lần lượt đặt quân X và O. Thắng khi tạo đủ 5 quân liên tiếp theo hàng ngang, dọc hoặc chéo.',
    mode: 'TURN_BASED',
    estimatedDuration: '3–5 phút',
    defaultTurnSeconds: 30,
    allowedTurnSeconds: [15, 30, 45, 60],
    p1Label: 'Quân X',
    p2Label: 'Quân O',
    p1Badge: 'X',
    p2Badge: 'O',
    defaultRoomName: 'Caro nhanh giữa giờ',
    accentColor: '#2563EB',
  },
  'connect-four': {
    id: 'connect-four',
    name: 'Nối 4 (Connect Four)',
    category: 'Chiến thuật',
    shortDescription: 'Thả quân theo cột 7×6, người nối được 4 quân thẳng hàng trước sẽ thắng.',
    rulesSummary: 'Mỗi lượt chọn 1 trong 7 cột để thả quân rơi xuống đáy. Nối 4 quân cùng màu liên tiếp theo mọi hướng để thắng.',
    mode: 'TURN_BASED',
    estimatedDuration: '2–3 phút',
    defaultTurnSeconds: 20,
    allowedTurnSeconds: [15, 20, 30, 45],
    p1Label: 'Quân Đỏ',
    p2Label: 'Quân Vàng',
    p1Badge: 'Đỏ',
    p2Badge: 'Vàng',
    defaultRoomName: 'Đấu Nối 4 nhanh',
    accentColor: '#E11D48',
  },
  'dots-and-boxes': {
    id: 'dots-and-boxes',
    name: 'Nối ô vuông',
    category: 'Chiến thuật',
    shortDescription: 'Nối các cạnh trên lưới 5×5 điểm. Hoàn thành ô vuông để ghi điểm và đi tiếp.',
    rulesSummary: 'Lần lượt nối 1 cạnh giữa hai chấm kề nhau. Khi khép kín được ô vuông, bạn chiếm ô đó và được thêm 1 lượt.',
    mode: 'TURN_BASED',
    estimatedDuration: '2–4 phút',
    defaultTurnSeconds: 20,
    allowedTurnSeconds: [15, 20, 30, 45],
    p1Label: 'Xanh',
    p2Label: 'Hồng',
    p1Badge: 'P1',
    p2Badge: 'P2',
    defaultRoomName: 'Nối ô vuông 5×5',
    accentColor: '#0284C7',
  },
  reversi: {
    id: 'reversi',
    name: 'Cờ lật (Reversi)',
    category: 'Chiến thuật',
    shortDescription: 'Kẹp quân đối thủ trên bàn 8×8 để lật thành màu của bạn. Nhiều quân nhất sẽ thắng.',
    rulesSummary: 'Đặt quân sao cho kẹp được ít nhất 1 quân đối thủ theo hàng ngang, dọc hoặc chéo. Kết thúc ván, bên nhiều quân hơn thắng.',
    mode: 'TURN_BASED',
    estimatedDuration: '4–6 phút',
    defaultTurnSeconds: 30,
    allowedTurnSeconds: [15, 20, 30, 45],
    p1Label: 'Quân Đen',
    p2Label: 'Quân Trắng',
    p1Badge: '●',
    p2Badge: '○',
    defaultRoomName: 'Cờ lật Othello',
    accentColor: '#059669',
  },
  battleship: {
    id: 'battleship',
    name: 'Bắn thuyền (Battleship)',
    category: 'Chiến thuật',
    shortDescription: 'Dàn 5 chiến hạm trên vùng biển 10×10 và truy tìm hạm đội đối thủ.',
    rulesSummary: 'Giai đoạn 1: Dàn 5 tàu (5, 4, 3, 3, 2 ô) bí mật. Giai đoạn 2: Luân phiên khai hỏa; bắn trúng được bắn tiếp cho tới khi chìm hết.',
    mode: 'TURN_BASED',
    estimatedDuration: '4–6 phút',
    defaultTurnSeconds: 25,
    allowedTurnSeconds: [15, 25, 35, 45],
    p1Label: 'Hạm đội 1',
    p2Label: 'Hạm đội 2',
    p1Badge: 'P1',
    p2Badge: 'P2',
    defaultRoomName: 'Hải chiến 10×10',
    accentColor: '#0EA5E9',
  },
  'number-race': {
    id: 'number-race',
    name: 'Đua tìm số 1–25',
    category: 'Tốc độ',
    shortDescription: 'Cùng tìm và bấm theo thứ tự từ 1 đến 25 trên bảng Schulte 5×5 nhanh hơn đối thủ.',
    rulesSummary: 'Cả hai chơi đồng thời trên cùng một bảng 25 số. Ai bấm đủ từ 1 tới 25 trước (hoặc cao hơn sau 90 giây) sẽ thắng.',
    mode: 'SIMULTANEOUS',
    estimatedDuration: '1–2 phút',
    defaultTurnSeconds: 90,
    allowedTurnSeconds: [60, 90, 120],
    p1Label: 'Người chơi 1',
    p2Label: 'Người chơi 2',
    p1Badge: 'P1',
    p2Badge: 'P2',
    defaultRoomName: 'Đua Schulte 1–25',
    accentColor: '#7C3AED',
  },
  'reaction-battle': {
    id: 'reaction-battle',
    name: 'Đấu phản xạ',
    category: 'Tốc độ',
    shortDescription: 'Chờ tín hiệu xanh bật sáng rồi nhấn nhanh nhất qua 5 hiệp (chạm 3 thắng).',
    rulesSummary: 'Không bấm khi đèn đang đỏ chờ. Khi tín hiệu chuyển xanh, người bấm nhanh hơn thắng hiệp. Bấm sớm bị xử thua hiệp.',
    mode: 'SIMULTANEOUS',
    estimatedDuration: '1–2 phút',
    defaultTurnSeconds: 15,
    allowedTurnSeconds: [15],
    p1Label: 'Người chơi 1',
    p2Label: 'Người chơi 2',
    p1Badge: 'P1',
    p2Badge: 'P2',
    defaultRoomName: 'So tốc độ phản xạ',
    accentColor: '#10B981',
  },
  'math-duel': {
    id: 'math-duel',
    name: 'Đấu tính nhẩm',
    category: 'Tốc độ',
    shortDescription: 'Tranh tài tính nhanh 10 câu hỏi trắc nghiệm. Trả lời đúng trước để ghi điểm.',
    rulesSummary: '10 câu phép tính nhanh (12 giây/câu). Người chọn đáp án đúng trước ghi 1 điểm; chạm 6 điểm thắng ngay.',
    mode: 'SIMULTANEOUS',
    estimatedDuration: '1–2 phút',
    defaultTurnSeconds: 12,
    allowedTurnSeconds: [12],
    p1Label: 'Người chơi 1',
    p2Label: 'Người chơi 2',
    p1Badge: 'P1',
    p2Badge: 'P2',
    defaultRoomName: 'Tính nhẩm siêu tốc',
    accentColor: '#D97706',
  },
  'memory-match': {
    id: 'memory-match',
    name: 'Lật thẻ (Memory Match)',
    category: 'Trí nhớ & Suy luận',
    shortDescription: 'Tìm 8 cặp biểu tượng trên lưới 4×4. Ghép đúng để ghi điểm và đi tiếp.',
    rulesSummary: 'Mỗi lượt lật 2 thẻ. Nếu trùng biểu tượng, bạn ghi 1 cặp điểm và được lật tiếp; nếu sai, thẻ úp lại và đổi lượt.',
    mode: 'TURN_BASED',
    estimatedDuration: '2–3 phút',
    defaultTurnSeconds: 20,
    allowedTurnSeconds: [15, 20, 30],
    p1Label: 'Người chơi 1',
    p2Label: 'Người chơi 2',
    p1Badge: 'P1',
    p2Badge: 'P2',
    defaultRoomName: 'Lật thẻ trí nhớ',
    accentColor: '#8B5CF6',
  },
  'bulls-and-cows': {
    id: 'bulls-and-cows',
    name: 'Đoán mã số',
    category: 'Trí nhớ & Suy luận',
    shortDescription: 'Đặt mật mã 4 chữ số khác nhau và giải mã đối thủ bằng gợi ý Bull & Cow.',
    rulesSummary: 'Mỗi bên đặt bí mật 4 chữ số khác nhau. Bull = đúng số & đúng vị trí; Cow = đúng số nhưng sai vị trí. Giải mã trước sẽ thắng.',
    mode: 'TURN_BASED',
    estimatedDuration: '3–5 phút',
    defaultTurnSeconds: 30,
    allowedTurnSeconds: [20, 30, 45, 60],
    p1Label: 'Người chơi 1',
    p2Label: 'Người chơi 2',
    p1Badge: 'P1',
    p2Badge: 'P2',
    defaultRoomName: 'Giải mã Bull & Cow',
    accentColor: '#F59E0B',
  },
};

export const ORDERED_GAME_LIST: GameMeta[] = [
  STATIC_GAME_CATALOG.gomoku,
  STATIC_GAME_CATALOG['connect-four'],
  STATIC_GAME_CATALOG['dots-and-boxes'],
  STATIC_GAME_CATALOG.reversi,
  STATIC_GAME_CATALOG.battleship,
  STATIC_GAME_CATALOG['number-race'],
  STATIC_GAME_CATALOG['reaction-battle'],
  STATIC_GAME_CATALOG['math-duel'],
  STATIC_GAME_CATALOG['memory-match'],
  STATIC_GAME_CATALOG['bulls-and-cows'],
];

export function resolveGameSlug(raw: string | undefined): GameType | null {
  if (!raw) return null;
  const normalized = raw.trim().toLowerCase();
  if (normalized === 'caro') return 'gomoku';
  return normalized in STATIC_GAME_CATALOG ? (normalized as GameType) : null;
}

export function mergeCatalogWithMeta(entries: GameCatalogEntry[] | undefined): GameMeta[] {
  if (!entries || entries.length === 0) return ORDERED_GAME_LIST;
  const byId = new Map(entries.map((entry) => [entry.id, entry]));
  return ORDERED_GAME_LIST.map((base) => {
    const remote = byId.get(base.id);
    if (!remote) return base;
    return {
      ...base,
      name: remote.name,
      shortDescription: remote.shortDescription,
      mode: remote.mode,
      estimatedDuration: remote.estimatedDuration,
      defaultTurnSeconds: remote.defaultTurnSeconds,
      allowedTurnSeconds: remote.allowedTurnSeconds.length > 0 ? remote.allowedTurnSeconds : base.allowedTurnSeconds,
    };
  });
}

export const WIN_REASON_LABELS: Record<GameWinReason, string> = {
  NORMAL: 'Đạt điều kiện thắng',
  TIMEOUT: 'Đối thủ hết thời gian',
  RESIGN: 'Đối thủ đầu hàng',
  FORFEIT_DISCONNECT: 'Đối thủ mất kết nối quá 15 giây',
  DRAW: 'Hai bên hòa nhau',
  SCORE_HIGHER: 'Điểm số cao hơn',
  ALL_SUNK: 'Đánh chìm toàn bộ hạm đội',
  COMPLETED_FIRST: 'Hoàn thành bảng số trước',
  CODE_CRACKED: 'Giải mã thành công 4/4',
};
