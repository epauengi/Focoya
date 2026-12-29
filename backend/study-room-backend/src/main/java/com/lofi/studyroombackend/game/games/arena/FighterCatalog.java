package com.lofi.studyroombackend.game.games.arena;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;

/**
 * Pure immutable catalog for Focoya's 24 fixed preset characters and 5 arena stages
 * in Solo Fighting Arena (zero JPA / Spring Data dependencies).
 */
public final class FighterCatalog {

    public enum FighterArchetype {
        MELEE("Cận chiến"),
        SWORDSMAN("Kiếm sĩ"),
        MAGE("Phép thuật"),
        RANGER("Xạ thủ"),
        TANK("Đấu sĩ"),
        ASSASSIN("Tốc độ");

        private final String label;

        FighterArchetype(String label) {
            this.label = label;
        }

        public String label() {
            return label;
        }
    }

    public enum SkillDelivery {
        MELEE_STRIKE,
        DASH_STRIKE,
        PROJECTILE,
        MULTI_SHOT,
        AOE_BURST,
        BEAM,
        METEOR,
        HEAL_SHOCKWAVE
    }

    public enum ElementVfx {
        ENERGY,
        CYAN_TECH,
        GOLDEN_SPIN,
        FROST_CRIMSON,
        ROSE_WAVE,
        SONIC_AMBER,
        TEAL_DRONE,
        EMERALD_BLADE,
        LIGHTNING,
        STAR_PINK,
        FIRE_RED,
        SPORE_CORAL,
        LULLABY_PINK,
        SHADOW_VIOLET,
        PSYCHIC_GOLD,
        WATER_OCEAN,
        EARTH_TEAL,
        AZURE_SWORD,
        ARCANE_PURPLE,
        MOON_SILVER,
        SOLAR_PLASMA,
        SLINGSHOT_GOLD,
        ESPRESSO_AMBER,
        NATURE_GREEN
    }

    public record SkillSpec(
            String id,
            String name,
            String description,
            SkillDelivery delivery,
            int damage,
            double range,
            double hitboxWidth,
            double speed,
            double knockbackX,
            double knockbackY,
            int startupTicks,
            int activeTicks,
            int recoveryTicks,
            int cooldownMs,
            int energyGain,
            int energyCost,
            int healAmount,
            int stunTicks
    ) {}

    public record FighterSpec(
            String code,
            String shortCode,
            String name,
            FighterArchetype archetype,
            String archetypeLabel,
            String title,
            ElementVfx vfx,
            String accentHex,
            String secondaryHex,
            int maxHp,
            double attackScale,
            double moveSpeed,
            double jumpForce,
            SkillSpec normalCombo,
            SkillSpec skill1,
            SkillSpec skill2,
            SkillSpec ultimate
    ) {}

    public record ArenaStageSpec(
            String key,
            String name,
            String subtitle,
            String backdropUrl,
            String floorColor,
            String accentColor,
            String fogColor
    ) {}

    private static final List<ArenaStageSpec> STAGES = List.of(
            new ArenaStageSpec(
                    "autumn",
                    "Làng Mùa Thu",
                    "Sân gỗ ấm giữa tán lá phong đỏ rực",
                    "/room-assets/autumn.png",
                    "#6e472b",
                    "#f59e0b",
                    "#3b2113"
            ),
            new ArenaStageSpec(
                    "sakura",
                    "Vườn Anh Đào",
                    "Con đường đá phủ cánh hoa đào bay trong gió",
                    "/room-assets/sakura-garden.jpg",
                    "#7d5a6d",
                    "#f472b6",
                    "#2c192a"
            ),
            new ArenaStageSpec(
                    "sunset",
                    "Bãi Biển Hoàng Hôn",
                    "Bờ cát vàng rực dưới ánh chiều tà",
                    "/room-assets/sunset.jpg",
                    "#8f6340",
                    "#fb923c",
                    "#2d1820"
            ),
            new ArenaStageSpec(
                    "space",
                    "Trạm Vũ Trụ",
                    "Sàn hợp kim không trọng lực ngoài quỹ đạo",
                    "/room-assets/space-station.jpg",
                    "#29354d",
                    "#818cf8",
                    "#0c1026"
            ),
            new ArenaStageSpec(
                    "rainy",
                    "Phố Mưa Đêm",
                    "Mặt đường ướt ánh đèn neon ấm áp",
                    "/room-assets/rainy.jpg",
                    "#2d3748",
                    "#38bdf8",
                    "#0f172a"
            )
    );

    private static final List<FighterSpec> FIGHTERS = List.of(
            fighter("skin_student", "s0", "Học Sinh Focoya", FighterArchetype.MELEE,
                    "Tân Binh Siêu Tập Trung", ElementVfx.ENERGY, "#60a5fa", "#dbeafe", 1060, 1.02, 0.24, 0.47,
                    melee("std_n", "Đấm Học Đường", "Chuỗi 3 đòn liên hoàn nhanh gọn", 36, 2.00, 0.86, 0.28, 0.08, 1, 2, 4, 15, 5),
                    dash("std_s1", "Lao Tốc Deadline", "Phóng người tung cú húc xuyên gió", 90, 2.8, 0.92, 0.64, 0.42, 0.18, 2, 4, 5, 4200, 22, 8),
                    proj("std_s2", "Phi Tiêu Bút Máy", "Ném luồng mực xanh tầm xa", 84, 8.4, 0.68, 0.50, 0.26, 0.10, 2, 2, 5, 4700, 20, 7),
                    ult("std_u", "Pomodoro Siêu Bộc Phá", "Bùng nổ sóng năng lượng xanh 100% tập trung", SkillDelivery.AOE_BURST, 250, 3.8, 2.0, 0.0, 0.58, 0.30, 5, 5, 10, 13)),

            fighter("skin_doraemon", "s8", "Doraemon", FighterArchetype.RANGER,
                    "Mèo Máy Thế Kỷ 22", ElementVfx.CYAN_TECH, "#38bdf8", "#f8fafc", 1050, 1.01, 0.22, 0.45,
                    melee("dor_n", "Gõ Búa Đồ Chơi", "Chuỗi đánh bằng búa Piko tầm gần", 35, 2.00, 0.85, 0.26, 0.08, 1, 2, 4, 14, 5),
                    proj("dor_s1", "Đại Bác Không Khí", "Bắn quả cầu khí nén cực mạnh", 90, 9.0, 0.78, 0.50, 0.34, 0.12, 2, 2, 5, 4400, 22, 8),
                    multi("dor_s2", "Mưa Bánh Rán", "Phóng 3 bảo bối liên tiếp tầm xa", 32, 8.5, 0.58, 0.46, 0.18, 0.08, 3, 3, 6, 5200, 8, 5),
                    ult("dor_u", "Bão Bảo Bối Tương Lai", "Tia năng lượng xuyên toàn sân từ túi thần kỳ", SkillDelivery.BEAM, 244, 9.6, 1.25, 0.0, 0.60, 0.24, 6, 5, 10, 13)),

            fighter("skin_chiikawa", "s9", "Chiikawa Usagi", FighterArchetype.ASSASSIN,
                    "Thỏ Năng Lượng Vô Tận", ElementVfx.GOLDEN_SPIN, "#facc15", "#fef3c7", 955, 1.04, 0.27, 0.50,
                    melee("chi_n", "Vung Gậy Ánh Sáng", "Đòn đánh nhanh như chớp liên hoàn", 33, 1.90, 0.82, 0.24, 0.08, 1, 2, 3, 15, 4),
                    dash("chi_s1", "Bật Nhảy Hỗn Loạn", "Lao vút xoay vòng qua đầu đối thủ", 86, 2.9, 0.90, 0.70, 0.38, 0.20, 1, 4, 5, 3900, 21, 8),
                    aoe("chi_s2", "Tiếng Hét Yaha!", "Sóng âm vàng đẩy văng kẻ áp sát", 84, 2.8, 1.38, 0.0, 0.48, 0.24, 2, 3, 5, 4700, 21, 8),
                    ult("chi_u", "Cơn Lốc Vàng Yaha!", "Mưa thiên thạch vàng rực dội xuống sân", SkillDelivery.METEOR, 226, 7.6, 2.0, 0.0, 0.52, 0.34, 5, 5, 10, 13)),

            fighter("skin_santa", "s7", "Ông Già Noel", FighterArchetype.TANK,
                    "Hiệp Sĩ Đêm Tuyết", ElementVfx.FROST_CRIMSON, "#f87171", "#fef2f2", 1160, 1.00, 0.20, 0.42,
                    melee("san_n", "Quất Bao Quà Nặng", "Cú đánh lực nặng đầy uy lực", 40, 2.15, 0.95, 0.34, 0.10, 2, 2, 5, 15, 6),
                    proj("san_s1", "Ném Hộp Quà Bất Ngờ", "Phóng hộp quà nổ tung băng tuyết", 90, 8.2, 0.80, 0.44, 0.30, 0.16, 3, 2, 6, 4600, 22, 8),
                    heal("san_s2", "Chuông Tuyết Chữa Lành", "Hồi 110 HP và tỏa sóng lạnh đẩy lui", 60, 2.8, 1.40, 0.0, 0.42, 0.18, 3, 3, 6, 7500, 18, 110, 7),
                    ult("san_u", "Bão Tuyết Bắc Cực", "Bùng nổ cơn bão băng khổng lồ khắp sàn", SkillDelivery.AOE_BURST, 254, 4.2, 2.2, 0.0, 0.58, 0.32, 6, 5, 11, 14)),

            fighter("skin_shizuka", "s10", "Shizuka", FighterArchetype.MAGE,
                    "Nghệ Sĩ Hoa Anh Đào", ElementVfx.ROSE_WAVE, "#f472b6", "#fdf2f8", 980, 1.00, 0.23, 0.46,
                    melee("shi_n", "Cung Vĩ Cầm Nhẹ", "Đòn đánh mềm mại kèm sóng âm", 34, 2.00, 0.82, 0.25, 0.08, 1, 2, 4, 15, 5),
                    proj("shi_s1", "Nốt Nhạc Gió Xuân", "Bắn chùm nốt nhạc hồng tốc độ cao", 86, 8.8, 0.72, 0.50, 0.24, 0.10, 2, 2, 5, 4100, 22, 7),
                    heal("shi_s2", "Khúc Hát Dịu Êm", "Hồi 105 HP và xua tan kẻ địch xung quanh", 58, 3.0, 1.50, 0.0, 0.40, 0.16, 3, 3, 6, 7400, 18, 105, 7),
                    ult("shi_u", "Bão Cánh Hoa Hồng", "Tia hào quang hoa đào quét dọc võ đài", SkillDelivery.BEAM, 244, 9.2, 1.35, 0.0, 0.52, 0.24, 5, 5, 10, 12)),

            fighter("skin_gian", "s12", "Chaien", FighterArchetype.TANK,
                    "Ca Sĩ Bạo Lực", ElementVfx.SONIC_AMBER, "#fb923c", "#a855f7", 1200, 1.04, 0.20, 0.43,
                    melee("gia_n", "Đấm Thép Chaien", "Cú đấm nặng khiến đối thủ bật ngửa", 41, 2.10, 0.95, 0.38, 0.12, 2, 2, 5, 15, 7),
                    dash("gia_s1", "Húc Vai Bão Táp", "Lao thẳng với lực công phá cực lớn", 94, 2.7, 1.00, 0.60, 0.50, 0.22, 2, 4, 6, 4700, 24, 10),
                    aoe("gia_s2", "Cất Giọng Hét Vang", "Sóng âm gây choáng diện rộng", 88, 3.2, 1.60, 0.0, 0.46, 0.24, 3, 3, 6, 5400, 22, 11),
                    ult("gia_u", "Liveshow Hủy Diệt", "Cơn chấn động sóng âm làm rung chuyển võ đài", SkillDelivery.AOE_BURST, 254, 4.1, 2.15, 0.0, 0.66, 0.34, 6, 5, 11, 15)),

            fighter("skin_suneo", "s13", "Xêkô", FighterArchetype.RANGER,
                    "Kỹ Sư Mô Hình RC", ElementVfx.TEAL_DRONE, "#0ea5e9", "#15803d", 990, 1.02, 0.25, 0.47,
                    melee("sun_n", "Chọc Ăng-Ten RC", "Đòn chọc gọn lẹ dễ giữ khoảng cách", 33, 2.05, 0.80, 0.26, 0.08, 1, 2, 3, 15, 4),
                    multi("sun_s1", "Phi Đội Drone Nhỏ", "Thả 3 tia năng lượng từ trực thăng RC", 31, 8.8, 0.56, 0.50, 0.18, 0.07, 2, 3, 5, 4500, 8, 5),
                    dash("sun_s2", "Né Nhanh Chiến Thuật", "Lướt nhanh né đòn và phản kích chớp nhoáng", 84, 2.8, 0.85, 0.68, 0.36, 0.16, 1, 3, 5, 4600, 21, 7),
                    ult("sun_u", "Siêu Robot Điều Khiển", "Phóng loạt tên lửa tia laser xuyên sân", SkillDelivery.BEAM, 242, 9.5, 1.20, 0.0, 0.55, 0.22, 5, 5, 10, 12)),

            fighter("skin_dekisugi", "s14", "Dekisugi", FighterArchetype.SWORDSMAN,
                    "Học Bá Toàn Diện", ElementVfx.EMERALD_BLADE, "#4ade80", "#1e293b", 1030, 1.03, 0.24, 0.47,
                    melee("dek_n", "Vung Thước Chuẩn Xác", "Đường đánh sắc gọn tốc độ chuẩn xác", 36, 2.15, 0.86, 0.26, 0.08, 1, 2, 4, 15, 5),
                    dash("dek_s1", "Đường Chéo Hoàn Hảo", "Lướt chém theo quỹ đạo hình học chuẩn xác", 90, 2.9, 0.92, 0.66, 0.38, 0.18, 2, 3, 5, 4400, 22, 8),
                    proj("dek_s2", "Quả Cầu Quỹ Đạo", "Bắn luồng quang học xanh ngọc tầm xa", 86, 8.9, 0.72, 0.52, 0.26, 0.12, 2, 2, 5, 4700, 21, 7),
                    ult("dek_u", "Định Lý Ánh Sáng", "Tia sáng chuẩn mực cắt ngang toàn chiến trường", SkillDelivery.BEAM, 242, 9.6, 1.25, 0.0, 0.56, 0.24, 5, 5, 10, 13)),

            fighter("skin_pikachu", "s15", "Pikachu", FighterArchetype.ASSASSIN,
                    "Chiến Binh Sấm Sét", ElementVfx.LIGHTNING, "#facc15", "#ef4444", 950, 1.05, 0.27, 0.50,
                    melee("pik_n", "Quất Đuôi Sắt", "Chuỗi 3 nhát đuôi thép tốc độ cao", 33, 1.95, 0.82, 0.25, 0.08, 1, 2, 3, 15, 4),
                    proj("pik_s1", "Tia Chớp Sấm Sét", "Phóng quả cầu điện cao áp cực nhanh", 86, 8.9, 0.74, 0.58, 0.28, 0.12, 2, 2, 4, 4100, 21, 8),
                    dash("pik_s2", "Đòn Tấn Công Nhanh", "Lao chớp điện xuyên thẳng mục tiêu", 90, 3.1, 0.92, 0.74, 0.42, 0.18, 1, 4, 5, 4600, 22, 9),
                    ult("pik_u", "Điện 100.000 Volt", "Cột sấm sét khổng lồ giáng xuống đối thủ", SkillDelivery.METEOR, 225, 8.0, 1.95, 0.0, 0.58, 0.34, 5, 5, 9, 13)),

            fighter("skin_kirby", "s16", "Kirby", FighterArchetype.MAGE,
                    "Chiến Binh Sao Hồng", ElementVfx.STAR_PINK, "#f472b6", "#fde047", 1010, 1.03, 0.24, 0.49,
                    melee("kir_n", "Vung Đũa Sao", "Đòn đánh đáng yêu nhưng uy lực cao", 35, 1.95, 0.88, 0.26, 0.08, 1, 2, 4, 15, 5),
                    multi("kir_s1", "Sao Băng Tam Liên", "Bắn 3 ngôi sao vàng tung tóe", 31, 8.4, 0.62, 0.46, 0.20, 0.08, 2, 3, 5, 4500, 8, 5),
                    aoe("kir_s2", "Hút Gió Phản Chấn", "Tạo xoáy sao quanh thân đẩy văng kẻ địch", 88, 2.9, 1.45, 0.0, 0.46, 0.22, 2, 3, 5, 4900, 22, 9),
                    ult("kir_u", "Siêu Tân Tinh Sao Băng", "Mưa sao hồng vàng hủy diệt toàn vùng", SkillDelivery.METEOR, 228, 7.8, 2.1, 0.0, 0.56, 0.34, 5, 5, 10, 13)),

            fighter("skin_mario", "s17", "Mario", FighterArchetype.MELEE,
                    "Huyền Thoại Nhảy Cao", ElementVfx.FIRE_RED, "#ef4444", "#2563eb", 1060, 1.03, 0.24, 0.49,
                    melee("mar_n", "Đấm Lò Xo Nóng", "Combo cận chiến cân bằng chắc chắn", 36, 2.00, 0.86, 0.30, 0.10, 1, 2, 4, 15, 5),
                    proj("mar_s1", "Cầu Lửa Liên Hoàn", "Ném cầu lửa rực cháy bay ngang sân", 86, 8.6, 0.72, 0.50, 0.28, 0.12, 2, 2, 5, 4300, 22, 7),
                    dash("mar_s2", "Siêu Đấm Uppercut", "Bật cao tung cú đấm bùng lửa", 94, 2.6, 0.96, 0.56, 0.38, 0.32, 2, 4, 6, 5000, 22, 10),
                    ult("mar_u", "Hỏa Cầu Đại Bộc Phá", "Tia lửa rồng đỏ thẫm quét ngang võ đài", SkillDelivery.BEAM, 242, 9.4, 1.30, 0.0, 0.58, 0.26, 5, 5, 10, 13)),

            fighter("skin_toad", "s18", "Toad", FighterArchetype.ASSASSIN,
                    "Nấm Đỏ Lanh Lẹ", ElementVfx.SPORE_CORAL, "#fb7185", "#ffffff", 965, 1.01, 0.26, 0.49,
                    melee("toa_n", "Cú Húc Mũ Nấm", "Đòn đánh nhanh với tầm bật tốt", 33, 1.90, 0.84, 0.26, 0.09, 1, 2, 3, 15, 4),
                    aoe("toa_s1", "Bùng Nổ Bào Tử", "Tỏa đám mây bào tử đỏ xung quanh", 86, 2.8, 1.40, 0.0, 0.40, 0.20, 2, 3, 5, 4300, 22, 9),
                    heal("toa_s2", "Nấm Xanh Hồi Sinh", "Hồi 100 HP và tạo vòng đệm đẩy lùi", 56, 2.6, 1.35, 0.0, 0.38, 0.16, 3, 3, 6, 7500, 18, 100, 7),
                    ult("toa_u", "Cơn Mưa Nấm Bộc Phá", "Hàng loạt bào tử nổ rơi thẳng xuống sàn", SkillDelivery.METEOR, 230, 7.6, 2.0, 0.0, 0.52, 0.30, 5, 5, 10, 12)),

            fighter("skin_jigglypuff", "s19", "Jigglypuff", FighterArchetype.MAGE,
                    "Giai Điệu Mộng Mơ", ElementVfx.LULLABY_PINK, "#f9a8d4", "#0ea5e9", 1010, 1.01, 0.23, 0.48,
                    melee("jig_n", "Vỗ Micro Hồng", "Đòn đánh mềm nhẹ nhưng hồi năng lượng nhanh", 34, 1.95, 0.84, 0.24, 0.08, 1, 2, 4, 17, 5),
                    aoe("jig_s1", "Bài Hát Ru Ngủ", "Sóng âm gây choáng lâu cho kẻ áp sát", 82, 3.2, 1.55, 0.0, 0.34, 0.16, 3, 3, 5, 5000, 24, 14),
                    dash("jig_s2", "Cuộn Tròn Phóng Tới", "Lăn tròn như trái bóng va đập cực mạnh", 92, 2.9, 0.96, 0.64, 0.44, 0.20, 2, 4, 5, 4600, 22, 9),
                    ult("jig_u", "Sóng Âm Siêu Khổng Lồ", "Bùng nổ hồng lam đẩy văng và gây choáng nặng", SkillDelivery.AOE_BURST, 254, 4.0, 2.1, 0.0, 0.58, 0.34, 5, 5, 10, 15)),

            fighter("skin_gengar", "s20", "Gengar", FighterArchetype.ASSASSIN,
                    "Bóng Ma Hư Không", ElementVfx.SHADOW_VIOLET, "#a78bfa", "#f87171", 970, 1.06, 0.26, 0.48,
                    melee("gen_n", "Vuốt Bóng Tối", "Chuỗi vuốt ma quái sát thương cao", 35, 2.05, 0.86, 0.26, 0.08, 1, 2, 4, 15, 5),
                    proj("gen_s1", "Quả Cầu Bóng Tối", "Bắn cầu ám ảnh tím đen tầm xa", 86, 8.8, 0.78, 0.50, 0.30, 0.12, 2, 2, 5, 4400, 22, 8),
                    dash("gen_s2", "Đột Kích Hư Không", "Biến ảnh lướt xuyên tấn công bất ngờ", 92, 3.1, 0.94, 0.72, 0.40, 0.20, 2, 4, 5, 5000, 22, 10),
                    ult("gen_u", "Ác Mộng Hư Không", "Vụ nổ hắc ám khổng lồ nghiền nát đối thủ", SkillDelivery.AOE_BURST, 244, 4.0, 2.15, 0.0, 0.62, 0.34, 5, 5, 10, 14)),

            fighter("skin_psyduck", "s21", "Psyduck", FighterArchetype.MAGE,
                    "Năng Lực Tâm Linh", ElementVfx.PSYCHIC_GOLD, "#fde047", "#38bdf8", 1020, 1.03, 0.22, 0.45,
                    melee("psy_n", "Cào Ngơ Ngác", "Đòn cận chiến kèm nhiễu loạn tâm linh", 35, 1.95, 0.84, 0.26, 0.09, 1, 2, 4, 15, 5),
                    proj("psy_s1", "Sóng Tâm Linh", "Phóng vòng năng lượng vàng chấn động", 88, 8.6, 0.76, 0.48, 0.32, 0.14, 2, 2, 5, 4400, 22, 9),
                    aoe("psy_s2", "Đau Đầu Bộc Phát", "Sóng xung kích 360 độ làm choáng mạnh", 92, 3.3, 1.65, 0.0, 0.48, 0.26, 3, 3, 6, 5300, 24, 13),
                    ult("psy_u", "Siêu Năng Lực Bão Vàng", "Cơn mưa sét tâm linh nhấn chìm chiến trường", SkillDelivery.METEOR, 230, 8.0, 2.15, 0.0, 0.56, 0.34, 5, 5, 10, 14)),

            fighter("skin_squirtle", "s22", "Squirtle", FighterArchetype.RANGER,
                    "Chiến Binh Thủy Triều", ElementVfx.WATER_OCEAN, "#38bdf8", "#a16207", 1060, 1.01, 0.23, 0.46,
                    melee("squ_n", "Húc Mai Rùa", "Đòn cận chiến phòng thủ vững vàng", 35, 1.95, 0.86, 0.28, 0.09, 1, 2, 4, 15, 5),
                    proj("squ_s1", "Súng Nước Áp Lực", "Bắn tia nước áp suất cao xuyên không", 88, 9.0, 0.74, 0.54, 0.30, 0.10, 2, 2, 5, 4200, 22, 8),
                    dash("squ_s2", "Xoay Mai Rùa Nước", "Thu mình lao xoay đầy tốc lực", 90, 2.9, 0.96, 0.62, 0.44, 0.20, 2, 4, 6, 4800, 22, 9),
                    ult("squ_u", "Đại Thủy Pháo", "Cột nước khổng lồ cuốn phăng mọi đối thủ", SkillDelivery.BEAM, 246, 9.8, 1.38, 0.0, 0.64, 0.24, 5, 5, 10, 13)),

            fighter("skin_snorlax", "s23", "Snorlax", FighterArchetype.TANK,
                    "Bức Tường Bất Khả Xâm Phạm", ElementVfx.EARTH_TEAL, "#2dd4bf", "#fef3c7", 1190, 1.00, 0.19, 0.42,
                    melee("sno_n", "Vả Tay Khổng Lồ", "Cú vả nặng nhất đấu trường", 42, 2.20, 1.00, 0.40, 0.12, 2, 2, 5, 15, 7),
                    aoe("sno_s1", "Giậm Chân Động Đất", "Tạo chấn động mặt đất đẩy bật đối thủ", 96, 3.4, 1.75, 0.0, 0.52, 0.28, 3, 4, 6, 5100, 24, 12),
                    heal("sno_s2", "Ngủ Ngon Hồi Lực", "Hồi 125 HP và bật sóng đẩy kẻ tới gần", 54, 2.8, 1.45, 0.0, 0.38, 0.16, 4, 3, 7, 8000, 18, 125, 7),
                    ult("sno_u", "Trọng Lực Siêu Trầm", "Sức ép địa chấn khổng lồ quanh Snorlax", SkillDelivery.AOE_BURST, 258, 4.3, 2.3, 0.0, 0.66, 0.36, 6, 5, 11, 15)),

            fighter("skin_sakura", "s3", "Chibi Maid Lam", FighterArchetype.SWORDSMAN,
                    "Kiếm Khách Ánh Lam", ElementVfx.AZURE_SWORD, "#60a5fa", "#eff6ff", 1010, 1.05, 0.25, 0.48,
                    melee("sak_n", "Trảm Kiếm Ánh Lam", "Chuỗi 3 nhát kiếm xanh sắc lẹm", 36, 2.20, 0.90, 0.27, 0.09, 1, 2, 4, 15, 5),
                    dash("sak_s1", "Nguyệt Ảnh Trảm", "Lướt nhanh chém xuyên qua phòng ngự", 90, 3.0, 0.96, 0.68, 0.40, 0.20, 2, 4, 5, 4400, 22, 9),
                    proj("sak_s2", "Kiếm Khí Lam Băng", "Phóng lưỡi kiếm gió cắt ngang màn hình", 84, 9.0, 0.78, 0.54, 0.28, 0.12, 2, 2, 5, 4800, 21, 7),
                    ult("sak_u", "Thiên Lam Loạn Vũ", "Bão kiếm ánh lam bùng nổ khắp sân đấu", SkillDelivery.BEAM, 238, 9.6, 1.32, 0.0, 0.60, 0.26, 5, 5, 10, 13)),

            fighter("skin_witch", "s11", "Phù Thủy Nhí", FighterArchetype.MAGE,
                    "Học Giả Ma Pháp Tím", ElementVfx.ARCANE_PURPLE, "#a78bfa", "#ede9fe", 970, 1.06, 0.23, 0.47,
                    melee("wit_n", "Đập Trượng Ma Pháp", "Đòn đánh phóng tia sáng huyền bí", 34, 2.05, 0.85, 0.24, 0.08, 1, 2, 4, 16, 5),
                    multi("wit_s1", "Tam Ấn Hư Không", "Bắn 3 tia ma pháp tím truy đuổi", 31, 9.0, 0.60, 0.50, 0.20, 0.09, 2, 3, 5, 4600, 8, 5),
                    aoe("wit_s2", "Vòng Tròn Cổ Ngữ", "Kích nổ vòng phép tím diện rộng", 90, 3.2, 1.65, 0.0, 0.46, 0.26, 3, 3, 6, 5200, 22, 11),
                    ult("wit_u", "Bão Thiên Thạch Huyền Bí", "Triệu hồi mưa sao băng tím dội xuống sân", SkillDelivery.METEOR, 225, 8.2, 2.2, 0.0, 0.58, 0.36, 6, 5, 10, 14)),

            fighter("skin_cat", "s4", "Mèo Đêm", FighterArchetype.ASSASSIN,
                    "Bóng Đêm Thầm Lặng", ElementVfx.MOON_SILVER, "#94a3b8", "#e2e8f0", 950, 1.06, 0.27, 0.50,
                    melee("cat_n", "Trảo Ảnh Đêm", "Combo tốc độ cao nhất trong 24 tướng", 33, 1.95, 0.84, 0.24, 0.08, 1, 2, 3, 15, 4),
                    dash("cat_s1", "Bước Nhảy Màn Đêm", "Lướt chém chí mạng đầy tốc độ", 90, 3.2, 0.92, 0.76, 0.40, 0.20, 1, 4, 5, 4100, 22, 9),
                    multi("cat_s2", "Phi Tiêu Trăng Khuyết", "Phóng 3 ám khí bạc song song", 30, 8.8, 0.58, 0.56, 0.18, 0.08, 2, 2, 5, 4800, 8, 5),
                    ult("cat_u", "Ám Sát Trăng Rằm", "Cú lướt chém diện rộng dưới ánh trăng bạc", SkillDelivery.AOE_BURST, 242, 3.9, 2.05, 0.0, 0.62, 0.32, 4, 5, 9, 14)),

            fighter("skin_astro", "s6", "Phi Hành Gia", FighterArchetype.RANGER,
                    "Chiến Binh Quỹ Đạo", ElementVfx.SOLAR_PLASMA, "#fb923c", "#e2e8f0", 1060, 1.02, 0.22, 0.49,
                    melee("ast_n", "Đấm Găng Không Gian", "Cú đấm hợp kim ổn định lực nặng", 36, 2.05, 0.88, 0.30, 0.10, 1, 2, 4, 15, 5),
                    proj("ast_s1", "Súng Plasma Cam", "Phóng đạn nhiệt hạch xuyên gió", 90, 9.2, 0.76, 0.55, 0.30, 0.12, 2, 2, 5, 4400, 22, 8),
                    aoe("ast_s2", "Lực Hấp Dẫn Đảo Chiều", "Sóng trọng lực hất tung kẻ đứng gần", 86, 3.1, 1.55, 0.0, 0.44, 0.32, 2, 3, 5, 5000, 22, 10),
                    ult("ast_u", "Pháo Vệ Tinh Mặt Trời", "Chùm tia plasma cực đại từ quỹ đạo", SkillDelivery.BEAM, 244, 9.8, 1.35, 0.0, 0.62, 0.28, 5, 5, 10, 13)),

            fighter("skin_librarian", "s1", "Bạn Mọt Sách", FighterArchetype.RANGER,
                    "Xạ Thủ Kính Tròn", ElementVfx.SLINGSHOT_GOLD, "#facc15", "#1e3a8a", 1000, 1.03, 0.23, 0.46,
                    melee("lib_n", "Đánh Sách Bìa Cứng", "Đòn đánh linh hoạt tích năng lượng tốt", 34, 2.00, 0.84, 0.25, 0.08, 1, 2, 4, 16, 5),
                    multi("lib_s1", "Xạ Kích Ná Cao Su", "Bắn 3 viên đạn vàng chuẩn xác", 31, 9.1, 0.56, 0.58, 0.20, 0.08, 2, 2, 5, 4400, 8, 5),
                    proj("lib_s2", "Đại Bác Ánh Đèn", "Phóng luồng ánh sáng bàn học cường độ cao", 88, 9.0, 0.78, 0.50, 0.30, 0.14, 2, 2, 5, 4800, 22, 8),
                    ult("lib_u", "Mưa Bão Thư Viện", "Hàng loạt thiên thạch sách vàng rơi khắp sân", SkillDelivery.METEOR, 228, 8.2, 2.1, 0.0, 0.56, 0.32, 5, 5, 10, 13)),

            fighter("skin_barista", "s2", "Barista Cà Phê", FighterArchetype.MELEE,
                    "Bậc Thầy Espresso", ElementVfx.ESPRESSO_AMBER, "#d97706", "#fef3c7", 1050, 1.01, 0.23, 0.46,
                    melee("bar_n", "Xoay Bình Pha Chế", "Chuỗi đánh ấm áp mà đầy tốc lực", 37, 2.05, 0.88, 0.29, 0.10, 1, 2, 4, 15, 5),
                    proj("bar_s1", "Tia Hơi Nước Nóng", "Phóng luồng hơi espresso tầm xa", 86, 8.6, 0.76, 0.52, 0.30, 0.12, 2, 2, 5, 4300, 22, 8),
                    heal("bar_s2", "Ly Latte Tỉnh Táo", "Hồi 100 HP và tỏa hương sóng nhiệt đẩy lui", 58, 2.8, 1.40, 0.0, 0.42, 0.18, 3, 3, 6, 7400, 18, 100, 7),
                    ult("bar_u", "Bão Lốc Cà Phê Đậm", "Vòng xoáy nhiệt năng hổ phách cực đại", SkillDelivery.AOE_BURST, 250, 3.9, 2.05, 0.0, 0.58, 0.30, 5, 5, 10, 13)),

            fighter("skin_bear", "s5", "Yêu Tinh Rừng Xanh", FighterArchetype.TANK,
                    "Hộ Vệ Cổ Thụ", ElementVfx.NATURE_GREEN, "#4ade80", "#fef3c7", 1150, 1.01, 0.21, 0.44,
                    melee("bea_n", "Đập Trượng Rễ Cây", "Đòn đánh tầm dài đầy vững chãi", 39, 2.15, 0.92, 0.34, 0.10, 2, 2, 5, 15, 6),
                    aoe("bea_s1", "Rễ Gai Trồi Lên", "Đánh bật kẻ địch xung quanh bằng rễ cây", 90, 3.2, 1.60, 0.0, 0.44, 0.28, 3, 3, 5, 4800, 22, 11),
                    heal("bea_s2", "Nhựa Sống Rừng Già", "Hồi 115 HP và hất văng đối thủ áp sát", 56, 2.8, 1.45, 0.0, 0.40, 0.18, 3, 3, 6, 7600, 18, 115, 7),
                    ult("bea_u", "Thịnh Nộ Đại Ngàn", "Bão năng lượng sinh mệnh xanh rực quét sạch sân", SkillDelivery.AOE_BURST, 252, 4.2, 2.2, 0.0, 0.62, 0.32, 6, 5, 11, 14))
    );

    private static final Map<String, FighterSpec> FIGHTERS_BY_CODE = indexFighters();
    private static final Map<String, ArenaStageSpec> STAGES_BY_KEY = indexStages();

    private FighterCatalog() {}

    public static List<FighterSpec> allFighters() {
        return FIGHTERS;
    }

    public static Optional<FighterSpec> findByCode(String code) {
        if (code == null || code.isBlank()) {
            return Optional.empty();
        }
        return Optional.ofNullable(FIGHTERS_BY_CODE.get(code.trim()));
    }

    public static boolean isValidFighterCode(String code) {
        return code != null && FIGHTERS_BY_CODE.containsKey(code.trim());
    }

    public static FighterSpec getOrDefault(String code) {
        if (code != null) {
            FighterSpec found = FIGHTERS_BY_CODE.get(code.trim());
            if (found != null) {
                return found;
            }
        }
        return FIGHTERS.get(0);
    }

    public static List<ArenaStageSpec> allStages() {
        return STAGES;
    }

    public static boolean isValidStageKey(String key) {
        return key != null && STAGES_BY_KEY.containsKey(key.trim());
    }

    public static ArenaStageSpec getStageOrDefault(String key) {
        if (key != null) {
            ArenaStageSpec found = STAGES_BY_KEY.get(key.trim());
            if (found != null) {
                return found;
            }
        }
        return STAGES.get(0);
    }

    private static Map<String, FighterSpec> indexFighters() {
        Map<String, FighterSpec> map = new LinkedHashMap<>();
        for (FighterSpec spec : FIGHTERS) {
            map.put(spec.code(), spec);
        }
        return Map.copyOf(map);
    }

    private static Map<String, ArenaStageSpec> indexStages() {
        Map<String, ArenaStageSpec> map = new LinkedHashMap<>();
        for (ArenaStageSpec stage : STAGES) {
            map.put(stage.key(), stage);
        }
        return Map.copyOf(map);
    }

    private static FighterSpec fighter(
            String code,
            String shortCode,
            String name,
            FighterArchetype archetype,
            String title,
            ElementVfx vfx,
            String accentHex,
            String secondaryHex,
            int maxHp,
            double attackScale,
            double moveSpeed,
            double jumpForce,
            SkillSpec normalCombo,
            SkillSpec skill1,
            SkillSpec skill2,
            SkillSpec ultimate
    ) {
        return new FighterSpec(
                code, shortCode, name, archetype, archetype.label(), title,
                vfx, accentHex, secondaryHex, maxHp, attackScale, moveSpeed, jumpForce,
                normalCombo, skill1, skill2, ultimate
        );
    }

    private static SkillSpec melee(
            String id, String name, String desc, int dmg, double range, double width,
            double kbX, double kbY, int startup, int active, int recovery, int energyGain, int stun
    ) {
        return new SkillSpec(id, name, desc, SkillDelivery.MELEE_STRIKE,
                dmg, range, width, 0.0, kbX, kbY, startup, active, recovery, 0, energyGain, 0, 0, stun);
    }

    private static SkillSpec dash(
            String id, String name, String desc, int dmg, double range, double width, double speed,
            double kbX, double kbY, int startup, int active, int recovery, int cdMs, int energyGain, int stun
    ) {
        return new SkillSpec(id, name, desc, SkillDelivery.DASH_STRIKE,
                dmg, range, width, speed, kbX, kbY, startup, active, recovery, cdMs, energyGain, 0, 0, stun);
    }

    private static SkillSpec proj(
            String id, String name, String desc, int dmg, double range, double width, double speed,
            double kbX, double kbY, int startup, int active, int recovery, int cdMs, int energyGain, int stun
    ) {
        return new SkillSpec(id, name, desc, SkillDelivery.PROJECTILE,
                dmg, range, width, speed, kbX, kbY, startup, active, recovery, cdMs, energyGain, 0, 0, stun);
    }

    private static SkillSpec multi(
            String id, String name, String desc, int dmg, double range, double width, double speed,
            double kbX, double kbY, int startup, int active, int recovery, int cdMs, int energyGain, int stun
    ) {
        return new SkillSpec(id, name, desc, SkillDelivery.MULTI_SHOT,
                dmg, range, width, speed, kbX, kbY, startup, active, recovery, cdMs, energyGain, 0, 0, stun);
    }

    private static SkillSpec aoe(
            String id, String name, String desc, int dmg, double range, double width, double speed,
            double kbX, double kbY, int startup, int active, int recovery, int cdMs, int energyGain, int stun
    ) {
        return new SkillSpec(id, name, desc, SkillDelivery.AOE_BURST,
                dmg, range, width, speed, kbX, kbY, startup, active, recovery, cdMs, energyGain, 0, 0, stun);
    }

    private static SkillSpec heal(
            String id, String name, String desc, int dmg, double range, double width, double speed,
            double kbX, double kbY, int startup, int active, int recovery, int cdMs, int energyGain, int healAmt, int stun
    ) {
        return new SkillSpec(id, name, desc, SkillDelivery.HEAL_SHOCKWAVE,
                dmg, range, width, speed, kbX, kbY, startup, active, recovery, cdMs, energyGain, 0, healAmt, stun);
    }

    private static SkillSpec ult(
            String id, String name, String desc, SkillDelivery delivery, int dmg, double range, double width,
            double speed, double kbX, double kbY, int startup, int active, int recovery, int stun
    ) {
        return new SkillSpec(id, name, desc, delivery,
                dmg, range, width, speed, kbX, kbY, startup, active, recovery, 0, 0, 100, 0, stun);
    }
}
