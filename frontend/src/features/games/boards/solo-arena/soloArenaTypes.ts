import { queryOptions } from '@tanstack/react-query';
import { apiRequest } from '../../../../auth/session';

export type FighterArchetype =
  | 'MELEE'
  | 'SWORDSMAN'
  | 'MAGE'
  | 'RANGER'
  | 'TANK'
  | 'ASSASSIN';

export type SkillDelivery =
  | 'MELEE_STRIKE'
  | 'DASH_STRIKE'
  | 'PROJECTILE'
  | 'MULTI_SHOT'
  | 'AOE_BURST'
  | 'BEAM'
  | 'METEOR'
  | 'HEAL_SHOCKWAVE';

export type FighterSkillSpec = {
  id: string;
  name: string;
  description: string;
  delivery: SkillDelivery;
  damage: number;
  range: number;
  hitboxWidth: number;
  speed: number;
  cooldownMs: number;
  energyGain: number;
  energyCost: number;
  healAmount: number;
};

export type SoloArenaFighterSpec = {
  code: string;
  shortCode: string;
  name: string;
  archetype: FighterArchetype;
  archetypeLabel: string;
  title: string;
  vfx: string;
  accentHex: string;
  secondaryHex: string;
  maxHp: number;
  attackScale: number;
  moveSpeed: number;
  jumpForce: number;
  normalCombo: FighterSkillSpec;
  skill1: FighterSkillSpec;
  skill2: FighterSkillSpec;
  ultimate: FighterSkillSpec;
};

export type SoloArenaFighterRosterEntry = {
  spec: SoloArenaFighterSpec;
  owned: boolean;
  rarity: 'COMMON' | 'RARE' | 'LEGENDARY';
  priceCoins: number;
};

export type SoloArenaStageSpec = {
  key: string;
  name: string;
  subtitle: string;
  backdropUrl: string;
  floorColor: string;
  accentColor: string;
  fogColor: string;
};

export type SoloArenaRosterResponse = {
  preferredFighterCode: string;
  fighters: SoloArenaFighterRosterEntry[];
  stages: SoloArenaStageSpec[];
};

export type SoloArenaPhase =
  | 'SELECT'
  | 'ROUND_INTRO'
  | 'FIGHTING'
  | 'ROUND_KO'
  | 'FINISHED';

export type SoloArenaFighterRuntime = {
  fighterCode: string;
  locked: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  facing: number;
  hp: number;
  maxHp: number;
  energy: number;
  maxEnergy: number;
  action: string;
  actionSkillSlot: string | null;
  actionTicks: number;
  actionTotalTicks?: number;
  actionElapsedTicks?: number;
  actionSeq?: number;
  comboStep: number;
  comboCount: number;
  stunTicks: number;
  invulnTicks: number;
  blocking: boolean;
  charging: boolean;
  moveDir?: number;
  canCancel?: boolean;
  cd1Ms: number;
  cd2Ms: number;
  dashCdMs: number;
};

export type SoloArenaProjectile = {
  id: number;
  owner: 'P1' | 'P2';
  vfx: string;
  accentHex: string;
  secondaryHex: string;
  x: number;
  y: number;
  vx: number;
  vy?: number;
  radius: number;
  empowered: boolean;
};

export type SoloArenaCombatEvent = {
  seq: number;
  kind: string;
  actor: 'P1' | 'P2' | null;
  target: 'P1' | 'P2' | null;
  value: number;
  x: number;
  y: number;
  label: string | null;
  colorHex: string;
};

export type SoloArenaState = {
  phase: SoloArenaPhase;
  round: number;
  maxRounds: number;
  roundsToWin: number;
  roundsP1: number;
  roundsP2: number;
  stage: string;
  roundSeconds: number;
  roundRemainingMs: number;
  selectDeadlineEpochMs: number;
  lastRoundWinner: 'P1' | 'P2' | null;
  lastRoundReason: string | null;
  tick: number;
  fighters: {
    P1: SoloArenaFighterRuntime;
    P2: SoloArenaFighterRuntime;
  };
  projectiles: SoloArenaProjectile[];
  events: SoloArenaCombatEvent[];
};

export const ARCHETYPE_FILTERS: readonly ('ALL' | FighterArchetype)[] = [
  'ALL',
  'MELEE',
  'SWORDSMAN',
  'MAGE',
  'RANGER',
  'TANK',
  'ASSASSIN',
];

export const ARCHETYPE_LABELS: Record<'ALL' | FighterArchetype, string> = {
  ALL: 'Tất cả',
  MELEE: 'Cận chiến',
  SWORDSMAN: 'Kiếm sĩ',
  MAGE: 'Phép thuật',
  RANGER: 'Xạ thủ',
  TANK: 'Đấu sĩ',
  ASSASSIN: 'Tốc độ',
};

export const ARENA_STAGES: readonly SoloArenaStageSpec[] = [
  {
    key: 'autumn',
    name: 'Làng Mùa Thu',
    subtitle: 'Sân gỗ ấm giữa tán lá phong đỏ rực',
    backdropUrl: '/room-assets/autumn.png',
    floorColor: '#6e472b',
    accentColor: '#f59e0b',
    fogColor: '#3b2113',
  },
  {
    key: 'sakura',
    name: 'Vườn Anh Đào',
    subtitle: 'Con đường đá phủ cánh hoa đào bay trong gió',
    backdropUrl: '/room-assets/sakura-garden.jpg',
    floorColor: '#7d5a6d',
    accentColor: '#f472b6',
    fogColor: '#2c192a',
  },
  {
    key: 'sunset',
    name: 'Bãi Biển Hoàng Hôn',
    subtitle: 'Bờ cát vàng rực dưới ánh chiều tà',
    backdropUrl: '/room-assets/sunset.jpg',
    floorColor: '#8f6340',
    accentColor: '#fb923c',
    fogColor: '#2d1820',
  },
  {
    key: 'space',
    name: 'Trạm Vũ Trụ',
    subtitle: 'Sàn hợp kim không trọng lực ngoài quỹ đạo',
    backdropUrl: '/room-assets/space-station.jpg',
    floorColor: '#29354d',
    accentColor: '#818cf8',
    fogColor: '#0c1026',
  },
  {
    key: 'rainy',
    name: 'Phố Mưa Đêm',
    subtitle: 'Mặt đường ướt ánh đèn neon ấm áp',
    backdropUrl: '/room-assets/rainy.jpg',
    floorColor: '#2d3748',
    accentColor: '#38bdf8',
    fogColor: '#0f172a',
  },
];

export function getStageSpec(key: string | undefined): SoloArenaStageSpec {
  return ARENA_STAGES.find((s) => s.key === key) ?? ARENA_STAGES[0];
}

function mkSkill(
  id: string,
  name: string,
  description: string,
  delivery: SkillDelivery,
  damage: number,
  range: number,
  hitboxWidth: number,
  speed: number,
  cooldownMs: number,
  energyGain: number,
  energyCost = 0,
  healAmount = 0,
): FighterSkillSpec {
  return {
    id, name, description, delivery, damage, range, hitboxWidth, speed,
    cooldownMs, energyGain, energyCost, healAmount,
  };
}

function mkFighter(
  code: string,
  shortCode: string,
  name: string,
  archetype: FighterArchetype,
  title: string,
  vfx: string,
  accentHex: string,
  secondaryHex: string,
  maxHp: number,
  attackScale: number,
  moveSpeed: number,
  jumpForce: number,
  normalCombo: FighterSkillSpec,
  skill1: FighterSkillSpec,
  skill2: FighterSkillSpec,
  ultimate: FighterSkillSpec,
): SoloArenaFighterSpec {
  return {
    code, shortCode, name, archetype, archetypeLabel: ARCHETYPE_LABELS[archetype],
    title, vfx, accentHex, secondaryHex, maxHp, attackScale, moveSpeed, jumpForce,
    normalCombo, skill1, skill2, ultimate,
  };
}

/** Static 1:1 mirror of backend FighterCatalog for instant render and offline parity tests. */
export const STATIC_SOLO_FIGHTERS: readonly SoloArenaFighterSpec[] = [
  mkFighter('skin_student', 's0', 'Học Sinh Focoya', 'MELEE', 'Quyền Thủ Siêu Tập Trung', 'ENERGY', '#60a5fa', '#dbeafe', 1060, 1.02, 0.24, 0.47,
    mkSkill('std_n', 'Đấm Học Đường', 'Chuỗi Jab-Cross nối đá lốc xoáy Taekwondo chuẩn lực', 'MELEE_STRIKE', 36, 2.0, 0.86, 0, 0, 15),
    mkSkill('std_s1', 'Lao Tốc Deadline', 'Phóng người tung cú đấm phản lực xuyên gió', 'DASH_STRIKE', 90, 2.8, 0.92, 0.64, 4200, 22),
    mkSkill('std_s2', 'Phi Tiêu Bút Máy', 'Ném bút máy mực xanh tầm xa xé gió chuẩn xác', 'PROJECTILE', 84, 8.4, 0.68, 0.5, 4700, 20),
    mkSkill('std_u', 'Pomodoro Siêu Bộc Phá', 'Bật hào quang đồng hồ 25 phút bùng nổ sóng xanh', 'AOE_BURST', 250, 3.8, 2.0, 0, 0, 0, 100)),
  mkFighter('skin_doraemon', 's8', 'Doraemon', 'RANGER', 'Mèo Máy Thế Kỷ 22', 'CYAN_TECH', '#38bdf8', '#f8fafc', 1050, 1.01, 0.22, 0.45,
    mkSkill('dor_n', 'Búa Đồ Chơi Piko', 'Chuỗi gõ búa Piko vui nhộn kết hợp xoay chong chóng tre', 'MELEE_STRIKE', 35, 2.0, 0.85, 0, 0, 14),
    mkSkill('dor_s1', 'Đại Bác Không Khí', 'Lắp pháo tay bạc bắn xung khí nén cực mạnh tầm xa', 'PROJECTILE', 90, 9.0, 0.78, 0.5, 4400, 22),
    mkSkill('dor_s2', 'Túi Thần Kỳ Liên Xạ', 'Rút từ túi 4 chiều phóng 3 bánh rán Dorayaki năng lượng', 'MULTI_SHOT', 32, 8.5, 0.58, 0.46, 5200, 8),
    mkSkill('dor_u', 'Đại Pháo Thế Kỷ 22', 'Mở Cánh Cửa Thần Kỳ khai hỏa đại pháo ánh sáng xuyên toàn sân', 'BEAM', 244, 9.6, 1.25, 0, 0, 0, 100)),
  mkFighter('skin_chiikawa', 's9', 'Chiikawa Usagi', 'ASSASSIN', 'Chiến Binh Thảo Phạt Yaha', 'GOLDEN_SPIN', '#facc15', '#fef3c7', 955, 1.04, 0.27, 0.5,
    mkSkill('chi_n', 'Gậy Nổ & Chĩa Thảo Phạt', 'Múa gậy vàng hai đầu kết hợp chĩa Sasumata siêu tăng động', 'MELEE_STRIKE', 33, 1.9, 0.82, 0, 0, 15),
    mkSkill('chi_s1', 'Cú Đạp Thỏ Ura!', 'Nhào lộn trên không phóng thẳng hai chân đạp văng mục tiêu', 'DASH_STRIKE', 86, 2.9, 0.9, 0.7, 3900, 21),
    mkSkill('chi_s2', 'Tiếng Hét Yaha!!', 'Hét vang sóng âm vàng rực đẩy bật mọi kẻ áp sát', 'AOE_BURST', 84, 2.8, 1.38, 0, 4700, 21),
    mkSkill('chi_u', 'Đại Thảo Phạt Hỗn Loạn', 'Xoay tít gậy vàng gọi cơn mưa sao băng Yaha dội khắp sân', 'METEOR', 226, 7.6, 2.0, 0, 0, 0, 100)),
  mkFighter('skin_santa', 's7', 'Ông Già Noel', 'TANK', 'Hiệp Sĩ Đêm Tuyết', 'FROST_CRIMSON', '#f87171', '#fef2f2', 1160, 1.0, 0.2, 0.42,
    mkSkill('san_n', 'Bao Quà Nặng Ký', 'Chuỗi quật bao quà đỏ kết hợp cú giậm bốt tuyết uy lực', 'MELEE_STRIKE', 40, 2.15, 0.95, 0, 0, 15),
    mkSkill('san_s1', 'Ném Hộp Quà Bất Ngờ', 'Ném hộp quà giáng sinh nổ tung mảnh băng tuyết', 'PROJECTILE', 90, 8.2, 0.8, 0.44, 4600, 22),
    mkSkill('san_s2', 'Chuông Tuyết Chữa Lành', 'Hồi 110 HP khi rung chuông vàng và tỏa sóng băng đẩy lui', 'HEAL_SHOCKWAVE', 60, 2.8, 1.4, 0, 7500, 18, 0, 110),
    mkSkill('san_u', 'Bão Tuyết Bắc Cực', 'Rung song chuông gọi cơn bão băng khổng lồ khắp sàn đấu', 'AOE_BURST', 254, 4.2, 2.2, 0, 0, 0, 100)),
  mkFighter('skin_shizuka', 's10', 'Shizuka', 'MAGE', 'Giai Điệu Hoa Anh Đào', 'ROSE_WAVE', '#f472b6', '#fdf2f8', 980, 1.0, 0.23, 0.46,
    mkSkill('shi_n', 'Khúc Vĩ Cầm Mùa Xuân', 'Kéo cung vĩ cầm thanh thoát kết hợp xoay ba-lê duyên dáng', 'MELEE_STRIKE', 34, 2.0, 0.82, 0, 0, 15),
    mkSkill('shi_s1', 'Âm Ba Vĩ Cầm', 'Kéo nốt cao chấn động phóng chùm nốt nhạc hồng xuyên gió', 'PROJECTILE', 86, 8.8, 0.72, 0.5, 4100, 22),
    mkSkill('shi_s2', 'Hương Hoa Dịu Êm', 'Hồi 105 HP trong làn hoa đào ấm áp và đẩy lùi kẻ áp sát', 'HEAL_SHOCKWAVE', 58, 3.0, 1.5, 0, 7400, 18, 0, 105),
    mkSkill('shi_u', 'Bản Giao Hưởng Anh Đào', 'Độc tấu vĩ cầm triệu hồi luồng bão hoa đào quét dọc sân đấu', 'BEAM', 244, 9.2, 1.35, 0, 0, 0, 100)),
  mkFighter('skin_gian', 's12', 'Chaien', 'TANK', 'Thủ Lĩnh Bóng Chày Jaian', 'SONIC_AMBER', '#fb923c', '#a855f7', 1200, 1.04, 0.2, 0.43,
    mkSkill('gia_n', 'Đấm Thép & Gậy Home-Run', 'Cú móc tay sắt nối pha vung gậy bóng chày Jaian cực nặng', 'MELEE_STRIKE', 41, 2.1, 0.95, 0, 0, 15),
    mkSkill('gia_s1', 'Cú Húc Bạo Chúa', 'Gồng vai lao thẳng nghiền ép mọi vật cản phía trước', 'DASH_STRIKE', 94, 2.7, 1.0, 0.6, 4700, 24),
    mkSkill('gia_s2', 'Giọng Hát Kinh Hoàng', 'Cầm micro ngân vang gây sóng âm choáng váng diện rộng', 'AOE_BURST', 88, 3.2, 1.6, 0, 5400, 22),
    mkSkill('gia_u', 'Siêu Liveshow Chaien', 'Song loa đại nhạc hội bùng nổ chấn động âm thanh hủy diệt', 'AOE_BURST', 254, 4.1, 2.15, 0, 0, 0, 100)),
  mkFighter('skin_suneo', 's13', 'Xêkô', 'RANGER', 'Thiếu Gia Công Nghệ RC', 'TEAL_DRONE', '#0ea5e9', '#15803d', 990, 1.02, 0.25, 0.47,
    mkSkill('sun_n', 'Điều Khiển Chiến Thuật', 'Ăng-ten điều khiển phối hợp drone hộ vệ quét tầm trung', 'MELEE_STRIKE', 33, 2.05, 0.8, 0, 0, 15),
    mkSkill('sun_s1', 'Phi Đội Trực Thăng RC', 'Ra lệnh quad-drone bắn liên hoàn 3 tia đạn năng lượng', 'MULTI_SHOT', 31, 8.8, 0.56, 0.5, 4500, 8),
    mkSkill('sun_s2', 'Động Cơ Phản Lực RC', 'Kích hoạt phản lực lướt nhanh né đòn và phản kích chớp nhoáng', 'DASH_STRIKE', 84, 2.8, 0.85, 0.68, 4600, 21),
    mkSkill('sun_u', 'Pháo Laser Binh Đoàn Thép', 'Triệu hồi hỏa lực robot điều khiển bắn chùm laser xuyên sân', 'BEAM', 242, 9.5, 1.2, 0, 0, 0, 100)),
  mkFighter('skin_dekisugi', 's14', 'Dekisugi', 'SWORDSMAN', 'Học Bá Toàn Năng', 'EMERALD_BLADE', '#4ade80', '#1e293b', 1030, 1.03, 0.24, 0.47,
    mkSkill('dek_n', 'Kiếm Pháp Hình Học', 'Đường kiếm thước ngọc chuẩn xác theo tỷ lệ vàng', 'MELEE_STRIKE', 36, 2.15, 0.86, 0, 0, 15),
    mkSkill('dek_s1', 'Định Lý Đường Chéo', 'Lướt chém chéo siêu tốc cắt qua khoảng trống phòng ngự', 'DASH_STRIKE', 90, 2.9, 0.92, 0.66, 4400, 22),
    mkSkill('dek_s2', 'Quả Cầu Thiên Văn', 'Phóng cầu quang học quỹ đạo sao từ bách khoa toàn thư', 'PROJECTILE', 86, 8.9, 0.72, 0.52, 4700, 21),
    mkSkill('dek_u', 'Lăng Kính Điểm 100', 'Hội tụ tri thức khai hỏa tia laser lục bảo cắt ngang võ đài', 'BEAM', 242, 9.6, 1.25, 0, 0, 0, 100)),
  mkFighter('skin_pikachu', 's15', 'Pikachu', 'ASSASSIN', 'Chuột Điện Kanto', 'LIGHTNING', '#facc15', '#ef4444', 950, 1.05, 0.27, 0.5,
    mkSkill('pik_n', 'Đuôi Sắt & Tia Lửa', 'Chuỗi húc tia lửa nối cú lộn dọc Đuôi Sắt sắc bén', 'MELEE_STRIKE', 33, 1.95, 0.82, 0, 0, 15),
    mkSkill('pik_s1', 'Quả Cầu Điện', 'Tích cầu điện cao áp ở chóp đuôi rồi quật phóng cực nhanh', 'PROJECTILE', 86, 8.9, 0.74, 0.58, 4100, 21),
    mkSkill('pik_s2', 'Điện Quang Nhất Thiểm', 'Bọc chớp vàng cao áp lao xuyên mục tiêu trong tích tắc', 'DASH_STRIKE', 90, 3.1, 0.92, 0.74, 4600, 22),
    mkSkill('pik_u', 'Điện 10 Vạn Volt', 'Bật cao phóng cột sấm sét 10 vạn Volt giáng thẳng xuống đối thủ', 'METEOR', 225, 8.0, 1.95, 0, 0, 0, 100)),
  mkFighter('skin_kirby', 's16', 'Kirby', 'MAGE', 'Chiến Binh Đũa Sao Hồng', 'STAR_PINK', '#f472b6', '#fde047', 1010, 1.03, 0.24, 0.49,
    mkSkill('kir_n', 'Vũ Điệu Đũa Sao', 'Vung Đũa Sao lấp lánh nối cú đá chân đỏ đáng yêu', 'MELEE_STRIKE', 35, 1.95, 0.88, 0, 0, 15),
    mkSkill('kir_s1', 'Phóng Sao Tam Liên', 'Phồng má vung Đũa Sao bắn 3 ngôi sao vàng xoay tít', 'MULTI_SHOT', 31, 8.4, 0.62, 0.46, 4500, 8),
    mkSkill('kir_s2', 'Xoáy Lốc Sao Băng', 'Xoay tròn tốc độ cao tạo lốc sao hồng đẩy văng đối phương', 'AOE_BURST', 88, 2.9, 1.45, 0, 4900, 22),
    mkSkill('kir_u', 'Siêu Tân Tinh Vũ Trụ', 'Bay vút lên không gọi mưa đại tinh cầu hồng vàng rực rỡ', 'METEOR', 228, 7.8, 2.1, 0, 0, 0, 100)),
  mkFighter('skin_mario', 's17', 'Mario', 'MELEE', 'Siêu Sao Vương Quốc Nấm', 'FIRE_RED', '#ef4444', '#2563eb', 1060, 1.03, 0.24, 0.49,
    mkSkill('mar_n', 'Quyền Cước Siêu Sao', 'Chuỗi đấm Jab-Cross nối cú đá xoay Smash kinh điển', 'MELEE_STRIKE', 36, 2.0, 0.86, 0, 0, 15),
    mkSkill('mar_s1', 'Cầu Lửa Hoa Lửa', 'Vung tay ném quả cầu lửa xoay rực cháy bay dọc sân đấu', 'PROJECTILE', 86, 8.6, 0.72, 0.5, 4300, 22),
    mkSkill('mar_s2', 'Cú Đấm Xu Vàng', 'Bật nhảy đấm móc vút lên trời làm văng đồng xu vàng rực', 'DASH_STRIKE', 94, 2.6, 0.96, 0.56, 5000, 22),
    mkSkill('mar_u', 'Hỏa Long Siêu Cấp', 'Tụ song cầu lửa phóng đôi rồng lửa xoáy kép quét sạch võ đài', 'BEAM', 242, 9.4, 1.3, 0, 0, 0, 100)),
  mkFighter('skin_toad', 's18', 'Toad', 'ASSASSIN', 'Hộ Vệ Nấm Lanh Lẹ', 'SPORE_CORAL', '#fb7185', '#ffffff', 965, 1.01, 0.26, 0.49,
    mkSkill('toa_n', 'Liên Đấm & Húc Mũ Nấm', 'Đấm liên hoàn tốc độ nối cú húc mũ nấm đàn hồi cực nhanh', 'MELEE_STRIKE', 33, 1.9, 0.84, 0, 0, 15),
    mkSkill('toa_s1', 'Phun Bào Tử Phản Kích', 'Bung tán mây bào tử hộ vệ đẩy bật kẻ địch xung quanh', 'AOE_BURST', 86, 2.8, 1.4, 0, 4300, 22),
    mkSkill('toa_s2', 'Nấm Xanh 1-UP', 'Hồi 100 HP nhờ Nấm 1-UP phát sáng và tạo xung kích đẩy lùi', 'HEAL_SHOCKWAVE', 56, 2.6, 1.35, 0, 7500, 18, 0, 100),
    mkSkill('toa_u', 'Mưa Sao Đội Trưởng Toad', 'Nhào lộn tung mưa ngôi sao và bào tử bộc phá khắp chiến trường', 'METEOR', 230, 7.6, 2.0, 0, 0, 0, 100)),
  mkFighter('skin_jigglypuff', 's19', 'Jigglypuff', 'MAGE', 'Ca Sĩ Bút Lông Hồng', 'LULLABY_PINK', '#f9a8d4', '#0ea5e9', 1010, 1.01, 0.23, 0.48,
    mkSkill('jig_n', 'Liên Hoàn Tát Yêu', 'Chuỗi vỗ tay mềm mại kết thúc bằng cú gõ micro bút lông', 'MELEE_STRIKE', 34, 1.95, 0.84, 0, 0, 17),
    mkSkill('jig_s1', 'Khúc Hát Ru Ngủ', 'Ngân nga giai điệu ru ngủ làm tê liệt kẻ địch áp sát', 'AOE_BURST', 82, 3.2, 1.55, 0, 5000, 24),
    mkSkill('jig_s2', 'Lăn Tròn Siêu Tốc', 'Cuộn tròn xoay tít trên mặt sàn lao thẳng húc bật mục tiêu', 'DASH_STRIKE', 92, 2.9, 0.96, 0.64, 4600, 22),
    mkSkill('jig_u', 'Thanh Âm Phồng Má', 'Phồng to giận dữ, bùng nổ sóng âm siêu thanh chấn động võ đài', 'AOE_BURST', 254, 4.0, 2.1, 0, 0, 0, 100)),
  mkFighter('skin_gengar', 's20', 'Gengar', 'ASSASSIN', 'Bóng Ma Tinh Nghịch', 'SHADOW_VIOLET', '#a78bfa', '#f87171', 970, 1.06, 0.26, 0.48,
    mkSkill('gen_n', 'Đấm & Vuốt Bóng Ma', 'Chuỗi đấm bóng tối và vuốt hắc ám từ nụ cười ma quái', 'MELEE_STRIKE', 35, 2.05, 0.86, 0, 0, 15),
    mkSkill('gen_s1', 'Quả Cầu Bóng Tối', 'Tụ cầu năng lượng hư không tím sẫm ném xuyên màn đêm', 'PROJECTILE', 86, 8.8, 0.78, 0.5, 4400, 22),
    mkSkill('gen_s2', 'Tiềm Ảnh Tập Kích', 'Tan vào bóng đen dưới mặt sàn rồi trồi lên chém úp bất ngờ', 'DASH_STRIKE', 92, 3.1, 0.94, 0.72, 5000, 22),
    mkSkill('gen_u', 'Thực Mộng Hắc Ám', 'Hóa khổng lồ nuốt trọn không gian bằng vụ nổ ác mộng tím đỏ', 'AOE_BURST', 244, 4.0, 2.15, 0, 0, 0, 100)),
  mkFighter('skin_psyduck', 's21', 'Psyduck', 'MAGE', 'Vịt Ngơ Siêu Niệm Lực', 'PSYCHIC_GOLD', '#fde047', '#38bdf8', 1020, 1.03, 0.22, 0.45,
    mkSkill('psy_n', 'Cào Loạn Hoảng Hốt', 'Nhắm tịt mắt vung vuốt cào liên hồi đầy bất ngờ', 'MELEE_STRIKE', 35, 1.95, 0.84, 0, 0, 15),
    mkSkill('psy_s1', 'Tia Sóng Niệm Lực', 'Ôm đầu phóng vòng sóng ngoại cảm làm nhiễu loạn đối thủ', 'PROJECTILE', 88, 8.6, 0.76, 0.48, 4400, 22),
    mkSkill('psy_s2', 'Đau Đầu Bộc Phát', 'Cơn nhức đầu chạm đỉnh kích nổ vòm tâm linh 360 độ gây choáng', 'AOE_BURST', 92, 3.3, 1.65, 0, 5300, 24),
    mkSkill('psy_u', 'Thức Tỉnh Ngoại Cảm', 'Lơ lửng mắt sáng xanh, giáng bão thiên lôi tâm linh xuống sàn đấu', 'METEOR', 230, 8.0, 2.15, 0, 0, 0, 100)),
  mkFighter('skin_squirtle', 's22', 'Squirtle', 'RANGER', 'Thủ Lĩnh Đội Quân Rùa', 'WATER_OCEAN', '#38bdf8', '#a16207', 1060, 1.01, 0.23, 0.46,
    mkSkill('squ_n', 'Đuôi Nước Liên Hoàn', 'Chuỗi chưởng nước nối cú quật đuôi xoáy sóng biển', 'MELEE_STRIKE', 35, 1.95, 0.86, 0, 0, 15),
    mkSkill('squ_s1', 'Súng Nước Cao Áp', 'Nén hơi phun luồng đạn nước xoáy áp suất cao tầm xa', 'PROJECTILE', 88, 9.0, 0.74, 0.54, 4200, 22),
    mkSkill('squ_s2', 'Rút Mai Xoay Tốc', 'Rút vào mai rùa xoay tít như đĩa nước húc văng đối phương', 'DASH_STRIKE', 90, 2.9, 0.96, 0.62, 4800, 22),
    mkSkill('squ_u', 'Đại Thủy Pháo', 'Đeo kính râm Đội Quân Squirtle, khai hỏa đại hồng thủy xuyên sân', 'BEAM', 246, 9.8, 1.38, 0, 0, 0, 100)),
  mkFighter('skin_snorlax', 's23', 'Snorlax', 'TANK', 'Hộ Pháp Ngủ Ngày', 'EARTH_TEAL', '#2dd4bf', '#fef3c7', 1190, 1.0, 0.19, 0.42,
    mkSkill('sno_n', 'Đấm Ngàn Cân', 'Chuỗi vả tay sumo kết hợp húc bụng ngàn cân uy lực', 'MELEE_STRIKE', 42, 2.2, 1.0, 0, 0, 15),
    mkSkill('sno_s1', 'Đè Bẹp Toàn Thân', 'Nhảy cao dập cả thân hình đồ sộ tạo địa chấn hất tung', 'AOE_BURST', 96, 3.4, 1.75, 0, 5100, 24),
    mkSkill('sno_s2', 'Ngủ Ngon Hồi Phục', 'Hồi 125 HP khi nằm ngáy thư thái và bật sóng đẩy kẻ tới gần', 'HEAL_SHOCKWAVE', 54, 2.8, 1.45, 0, 8000, 18, 0, 125),
    mkSkill('sno_u', 'Bánh Kếp Nghiền Nát', 'Bừng tỉnh bật tung lên không rồi giáng cú đập thiên thạch rung chuyển võ đài', 'AOE_BURST', 258, 4.3, 2.3, 0, 0, 0, 100)),
  mkFighter('skin_sakura', 's3', 'Chibi Maid Lam', 'SWORDSMAN', 'Kiếm Khách Rút Kiếm Iaido', 'AZURE_SWORD', '#60a5fa', '#eff6ff', 1010, 1.05, 0.25, 0.48,
    mkSkill('sak_n', 'Bạt Đao Ánh Lam', 'Rút katana từ bao kiếm xanh thực hiện chuỗi chém Battōjutsu', 'MELEE_STRIKE', 36, 2.2, 0.9, 0, 0, 15),
    mkSkill('sak_s1', 'Nguyệt Ảnh Trảm', 'Lướt chớp ánh lam chém xuyên qua phòng ngự đối phương', 'DASH_STRIKE', 90, 3.0, 0.96, 0.68, 4400, 22),
    mkSkill('sak_s2', 'Kiếm Khí Lam Băng', 'Phóng lưỡi trăng kiếm gió cắt ngang màn hình', 'PROJECTILE', 84, 9.0, 0.78, 0.54, 4800, 21),
    mkSkill('sak_u', 'Thiên Lam Loạn Vũ', 'Bão kiếm ánh lam kèm cánh hoa băng bùng nổ toàn chiến trường', 'BEAM', 238, 9.6, 1.32, 0, 0, 0, 100)),
  mkFighter('skin_witch', 's11', 'Phù Thủy Nhí', 'MAGE', 'Học Giả Ma Pháp Cổ Ngữ', 'ARCANE_PURPLE', '#a78bfa', '#ede9fe', 970, 1.06, 0.23, 0.47,
    mkSkill('wit_n', 'Trượng Nguyệt Quang', 'Vung trượng trăng khuyết cùng sách phép cổ ngữ lơ lửng', 'MELEE_STRIKE', 34, 2.05, 0.85, 0, 0, 16),
    mkSkill('wit_s1', 'Tam Ấn Hư Không', 'Mở sách cổ ngữ phóng 3 ấn ma pháp tím truy đuổi', 'MULTI_SHOT', 31, 9.0, 0.6, 0.5, 4600, 8),
    mkSkill('wit_s2', 'Vòng Tròn Cổ Ngữ', 'Cắm trượng xuống đất kích nổ ma trận cổ ngữ tím diện rộng', 'AOE_BURST', 90, 3.2, 1.65, 0, 5200, 22),
    mkSkill('wit_u', 'Mưa Sao Băng Huyền Bí', 'Bay cao ngâm chú gọi bão thiên thạch tím dội khắp sân đấu', 'METEOR', 225, 8.2, 2.2, 0, 0, 0, 100)),
  mkFighter('skin_cat', 's4', 'Mèo Đêm', 'ASSASSIN', 'Song Trảo Ánh Trăng', 'MOON_SILVER', '#94a3b8', '#e2e8f0', 950, 1.06, 0.27, 0.5,
    mkSkill('cat_n', 'Song Trảo Ảnh Đêm', 'Combo cào chữ X tốc độ cao nhất trong 24 đấu sĩ', 'MELEE_STRIKE', 33, 1.95, 0.84, 0, 0, 15),
    mkSkill('cat_s1', 'Bước Nhảy Màn Đêm', 'Lướt săn mồi tốc độ chém chí mạng dưới ánh trăng bạc', 'DASH_STRIKE', 90, 3.2, 0.92, 0.76, 4100, 22),
    mkSkill('cat_s2', 'Phi Tiêu Trăng Khuyết', 'Nhảy xoay phóng 3 ám khí bạc song song tầm xa', 'MULTI_SHOT', 30, 8.8, 0.58, 0.56, 4800, 8),
    mkSkill('cat_u', 'Ám Sát Trăng Rằm', 'Múa song trảo ánh trăng tạo vòng chém hủy diệt diện rộng', 'AOE_BURST', 242, 3.9, 2.05, 0, 0, 0, 100)),
  mkFighter('skin_astro', 's6', 'Phi Hành Gia', 'RANGER', 'Chiến Binh Quỹ Đạo', 'SOLAR_PLASMA', '#fb923c', '#e2e8f0', 1060, 1.02, 0.22, 0.49,
    mkSkill('ast_n', 'Đấm Phản Lực Không Gian', 'Cú đấm hợp kim trọng lực thấp nối móc đẩy phản lực', 'MELEE_STRIKE', 36, 2.05, 0.88, 0, 0, 15),
    mkSkill('ast_s1', 'Pháo Nhiệt Hạch', 'Khai hỏa súng Plasma cam phóng đạn nhiệt hạch xuyên gió', 'PROJECTILE', 90, 9.2, 0.76, 0.55, 4400, 22),
    mkSkill('ast_s2', 'Đảo Chiều Trọng Lực', 'Bật xung không trọng lực hất tung mọi kẻ đứng gần', 'AOE_BURST', 86, 3.1, 1.55, 0, 5000, 22),
    mkSkill('ast_u', 'Pháo Vệ Tinh Mặt Trời', 'Nạp năng lượng khai hỏa chùm tia plasma cực đại từ quỹ đạo', 'BEAM', 244, 9.8, 1.35, 0, 0, 0, 100)),
  mkFighter('skin_librarian', 's1', 'Bạn Mọt Sách', 'RANGER', 'Thiện Xạ Kính Tròn', 'SLINGSHOT_GOLD', '#facc15', '#1e3a8a', 1000, 1.03, 0.23, 0.46,
    mkSkill('lib_n', 'Phản Đòn Bìa Cứng', 'Đỡ sách giáo khoa nối cú đá nhanh tích năng lượng tốt', 'MELEE_STRIKE', 34, 2.0, 0.84, 0, 0, 16),
    mkSkill('lib_s1', 'Thiện Xạ Bách Phát', 'Rút súng tia chớp trong 0,1 giây bắn 3 phát chuẩn xác tuyệt đối', 'MULTI_SHOT', 31, 9.1, 0.56, 0.58, 4400, 8),
    mkSkill('lib_s2', 'Đèn Pin Thu Nhỏ', 'Chiếu luồng sóng Đèn Pin Thu Nhỏ cường độ cao ép lùi đối thủ', 'PROJECTILE', 88, 9.0, 0.78, 0.5, 4800, 22),
    mkSkill('lib_u', 'Xạ Thủ Ngân Hà', 'Song súng thiện xạ gọi mưa sao băng ánh vàng dội khắp võ đài', 'METEOR', 228, 8.2, 2.1, 0, 0, 0, 100)),
  mkFighter('skin_barista', 's2', 'Barista Cà Phê', 'MELEE', 'Bậc Thầy Espresso', 'ESPRESSO_AMBER', '#d97706', '#fef3c7', 1050, 1.01, 0.23, 0.46,
    mkSkill('bar_n', 'Song Khí Bình Pha', 'Vung bình đánh sữa và portafilter nối cú đá xoay Capoeira', 'MELEE_STRIKE', 37, 2.05, 0.88, 0, 0, 15),
    mkSkill('bar_s1', 'Tia Hơi Nước Áp Suất', 'Phóng luồng hơi espresso nóng hổi quét ngang tầm xa', 'PROJECTILE', 86, 8.6, 0.76, 0.52, 4300, 22),
    mkSkill('bar_s2', 'Ly Latte Tỉnh Táo', 'Hồi 100 HP với ly Latte thơm ấm và tỏa sóng nhiệt đẩy lui', 'HEAL_SHOCKWAVE', 58, 2.8, 1.4, 0, 7400, 18, 0, 100),
    mkSkill('bar_u', 'Bão Lốc Espresso', 'Xoay vòng tạo lốc nhiệt năng cà phê đậm đặc cực đại', 'AOE_BURST', 250, 3.9, 2.05, 0, 0, 0, 100)),
  mkFighter('skin_bear', 's5', 'Yêu Tinh Rừng Xanh', 'TANK', 'Hộ Vệ Cổ Thụ', 'NATURE_GREEN', '#4ade80', '#fef3c7', 1150, 1.01, 0.21, 0.44,
    mkSkill('bea_n', 'Trượng Rễ Cổ Thụ', 'Đường trượng rừng già vững chãi kết hợp cú đạp đẩy lui', 'MELEE_STRIKE', 39, 2.15, 0.92, 0, 0, 15),
    mkSkill('bea_s1', 'Rễ Gai Trồi Lên', 'Cắm trượng xuống đất triệu hồi rễ gai đánh bật đối thủ', 'AOE_BURST', 90, 3.2, 1.6, 0, 4800, 22),
    mkSkill('bea_s2', 'Nhựa Sống Rừng Già', 'Hồi 115 HP từ sinh khí cổ thụ và hất văng kẻ áp sát', 'HEAL_SHOCKWAVE', 56, 2.8, 1.45, 0, 7600, 18, 0, 115),
    mkSkill('bea_u', 'Thịnh Nộ Đại Ngàn', 'Bùng nổ bão sinh mệnh xanh rực quét sạch toàn chiến trường', 'AOE_BURST', 252, 4.2, 2.2, 0, 0, 0, 100)),
];

export const STATIC_FIGHTERS_BY_CODE: Record<string, SoloArenaFighterSpec> = Object.fromEntries(
  STATIC_SOLO_FIGHTERS.map((f) => [f.code, f]),
);

export function getFighterSpec(code: string | null | undefined, roster?: SoloArenaFighterRosterEntry[]): SoloArenaFighterSpec {
  if (code && roster) {
    const found = roster.find((r) => r.spec.code === code);
    if (found) return found.spec;
  }
  if (code && STATIC_FIGHTERS_BY_CODE[code]) {
    return STATIC_FIGHTERS_BY_CODE[code];
  }
  return STATIC_SOLO_FIGHTERS[0];
}

export const FALLBACK_ROSTER: SoloArenaRosterResponse = {
  preferredFighterCode: 'skin_student',
  fighters: STATIC_SOLO_FIGHTERS.map((spec) => ({
    spec,
    owned: spec.code === 'skin_student',
    rarity: 'COMMON',
    priceCoins: 0,
  })),
  stages: [...ARENA_STAGES],
};

function asNum(v: unknown, fallback = 0): number {
  return typeof v === 'number' && Number.isFinite(v) ? v : fallback;
}

function asStr(v: unknown, fallback = ''): string {
  return typeof v === 'string' ? v : fallback;
}

function parseFighterRuntime(raw: unknown, fallbackCode: string): SoloArenaFighterRuntime {
  const o = (raw && typeof raw === 'object' && !Array.isArray(raw)) ? raw as Record<string, unknown> : {};
  const maxHp = Math.max(1, asNum(o.maxHp, 1000));
  return {
    fighterCode: asStr(o.fighterCode, fallbackCode),
    locked: Boolean(o.locked),
    x: asNum(o.x, fallbackCode === 'skin_student' ? -3.2 : 3.2),
    y: asNum(o.y, 0),
    vx: asNum(o.vx, 0),
    vy: asNum(o.vy, 0),
    facing: asNum(o.facing, fallbackCode === 'skin_student' ? 1 : -1) >= 0 ? 1 : -1,
    hp: Math.max(0, Math.min(maxHp, asNum(o.hp, maxHp))),
    maxHp,
    energy: Math.max(0, Math.min(300, asNum(o.energy, 0))),
    maxEnergy: Math.max(100, asNum(o.maxEnergy, 300)),
    action: asStr(o.action, 'IDLE'),
    actionSkillSlot: typeof o.actionSkillSlot === 'string' ? o.actionSkillSlot : null,
    actionTicks: asNum(o.actionTicks, 0),
    actionTotalTicks: asNum(o.actionTotalTicks, 0),
    actionElapsedTicks: asNum(o.actionElapsedTicks, 0),
    actionSeq: asNum(o.actionSeq, 0),
    comboStep: asNum(o.comboStep, 0),
    comboCount: asNum(o.comboCount, 0),
    stunTicks: asNum(o.stunTicks, 0),
    invulnTicks: asNum(o.invulnTicks, 0),
    blocking: Boolean(o.blocking),
    charging: Boolean(o.charging),
    moveDir: asNum(o.moveDir, 0),
    canCancel: Boolean(o.canCancel),
    cd1Ms: Math.max(0, asNum(o.cd1Ms, 0)),
    cd2Ms: Math.max(0, asNum(o.cd2Ms, 0)),
    dashCdMs: Math.max(0, asNum(o.dashCdMs, 0)),
  };
}

const VALID_PHASES = new Set<SoloArenaPhase>(['SELECT', 'ROUND_INTRO', 'FIGHTING', 'ROUND_KO', 'FINISHED']);

export function parseSoloArenaState(raw: Record<string, unknown>): SoloArenaState | null {
  if (!raw || typeof raw !== 'object') return null;
  const phaseStr = asStr(raw.phase, '');
  if (!VALID_PHASES.has(phaseStr as SoloArenaPhase)) return null;
  const fightersObj = (raw.fighters && typeof raw.fighters === 'object' && !Array.isArray(raw.fighters))
    ? raw.fighters as Record<string, unknown>
    : null;
  if (!fightersObj || !fightersObj.P1 || !fightersObj.P2) return null;

  const projectiles: SoloArenaProjectile[] = [];
  if (Array.isArray(raw.projectiles)) {
    for (const item of raw.projectiles) {
      if (!item || typeof item !== 'object') continue;
      const p = item as Record<string, unknown>;
      const owner = p.owner === 'P2' ? 'P2' : 'P1';
      projectiles.push({
        id: asNum(p.id, 0),
        owner,
        vfx: asStr(p.vfx, 'ENERGY'),
        accentHex: asStr(p.accentHex, '#60a5fa'),
        secondaryHex: asStr(p.secondaryHex, '#ffffff'),
        x: asNum(p.x, 0),
        y: asNum(p.y, 1),
        vx: asNum(p.vx, 0),
        vy: asNum(p.vy, 0),
        radius: Math.max(0.2, asNum(p.radius, 0.5)),
        empowered: Boolean(p.empowered),
      });
    }
  }

  const events: SoloArenaCombatEvent[] = [];
  if (Array.isArray(raw.events)) {
    for (const item of raw.events) {
      if (!item || typeof item !== 'object') continue;
      const e = item as Record<string, unknown>;
      events.push({
        seq: asNum(e.seq, 0),
        kind: asStr(e.kind, ''),
        actor: e.actor === 'P1' || e.actor === 'P2' ? e.actor : null,
        target: e.target === 'P1' || e.target === 'P2' ? e.target : null,
        value: asNum(e.value, 0),
        x: asNum(e.x, 0),
        y: asNum(e.y, 1),
        label: typeof e.label === 'string' ? e.label : null,
        colorHex: asStr(e.colorHex, '#fbbf24'),
      });
    }
  }

  return {
    phase: phaseStr as SoloArenaPhase,
    round: Math.max(1, asNum(raw.round, 1)),
    maxRounds: Math.max(1, asNum(raw.maxRounds, 3)),
    roundsToWin: Math.max(1, asNum(raw.roundsToWin, 2)),
    roundsP1: Math.max(0, asNum(raw.roundsP1, 0)),
    roundsP2: Math.max(0, asNum(raw.roundsP2, 0)),
    stage: asStr(raw.stage, 'autumn'),
    roundSeconds: Math.max(15, asNum(raw.roundSeconds, 60)),
    roundRemainingMs: Math.max(0, asNum(raw.roundRemainingMs, 0)),
    selectDeadlineEpochMs: asNum(raw.selectDeadlineEpochMs, 0),
    lastRoundWinner: raw.lastRoundWinner === 'P1' || raw.lastRoundWinner === 'P2' ? raw.lastRoundWinner : null,
    lastRoundReason: typeof raw.lastRoundReason === 'string' ? raw.lastRoundReason : null,
    tick: asNum(raw.tick, 0),
    fighters: {
      P1: parseFighterRuntime(fightersObj.P1, 'skin_student'),
      P2: parseFighterRuntime(fightersObj.P2, 'skin_doraemon'),
    },
    projectiles,
    events,
  };
}

export function parseSoloArenaRoster(raw: unknown): SoloArenaRosterResponse {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return FALLBACK_ROSTER;
  }
  const obj = raw as Record<string, unknown>;
  const rawFighters = Array.isArray(obj.fighters) ? obj.fighters : [];
  if (rawFighters.length === 0) {
    return FALLBACK_ROSTER;
  }
  const fighters: SoloArenaFighterRosterEntry[] = rawFighters.map((entry) => {
    const rec = entry as Record<string, unknown>;
    const spec = rec.spec as SoloArenaFighterSpec;
    const rarity = rec.rarity === 'RARE' || rec.rarity === 'LEGENDARY' ? rec.rarity : 'COMMON';
    return {
      spec,
      owned: Boolean(rec.owned),
      rarity,
      priceCoins: asNum(rec.priceCoins, 0),
    };
  });
  const stages = Array.isArray(obj.stages) && obj.stages.length > 0
    ? (obj.stages as SoloArenaStageSpec[])
    : [...ARENA_STAGES];
  return {
    preferredFighterCode: asStr(obj.preferredFighterCode, 'skin_student'),
    fighters,
    stages,
  };
}

export async function fetchSoloArenaRoster(signal?: AbortSignal): Promise<SoloArenaRosterResponse> {
  const response = await apiRequest('/games/solo-arena/roster', { signal, cache: 'no-store' });
  return parseSoloArenaRoster(await response.json());
}

export function soloArenaRosterQuery() {
  return queryOptions({
    queryKey: ['games', 'solo-arena', 'roster'],
    queryFn: ({ signal }) => fetchSoloArenaRoster(signal),
    staleTime: 60_000,
    retry: 1,
  });
}
