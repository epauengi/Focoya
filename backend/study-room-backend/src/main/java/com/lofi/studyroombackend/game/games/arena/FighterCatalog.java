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
                    "Quyền Thủ Siêu Tập Trung", ElementVfx.ENERGY, "#60a5fa", "#dbeafe", 1060, 1.02, 0.24, 0.47,
                    melee("std_n", "Đấm Học Đường", "Chuỗi Jab-Cross nối đá lốc xoáy Taekwondo chuẩn lực", 36, 2.00, 0.86, 0.28, 0.08, 1, 2, 4, 15, 5),
                    dash("std_s1", "Lao Tốc Deadline", "Phóng người tung cú đấm phản lực xuyên gió", 90, 2.8, 0.92, 0.64, 0.42, 0.18, 2, 4, 5, 4200, 22, 8),
                    proj("std_s2", "Phi Tiêu Bút Máy", "Ném bút máy mực xanh tầm xa xé gió chuẩn xác", 84, 8.4, 0.68, 0.50, 0.26, 0.10, 2, 2, 5, 4700, 20, 7),
                    ult("std_u", "Pomodoro Siêu Bộc Phá", "Bật hào quang đồng hồ 25 phút bùng nổ sóng xanh", SkillDelivery.AOE_BURST, 250, 3.8, 2.0, 0.0, 0.58, 0.30, 5, 5, 10, 13)),

            fighter("skin_doraemon", "s8", "Doraemon", FighterArchetype.RANGER,
                    "Mèo Máy Thế Kỷ 22", ElementVfx.CYAN_TECH, "#38bdf8", "#f8fafc", 1050, 1.01, 0.22, 0.45,
                    melee("dor_n", "Búa Đồ Chơi Piko", "Chuỗi gõ búa Piko vui nhộn kết hợp xoay chong chóng tre", 35, 2.00, 0.85, 0.26, 0.08, 1, 2, 4, 14, 5),
                    proj("dor_s1", "Đại Bác Không Khí", "Lắp pháo tay bạc bắn xung khí nén cực mạnh tầm xa", 90, 9.0, 0.78, 0.50, 0.34, 0.12, 2, 2, 5, 4400, 22, 8),
                    multi("dor_s2", "Túi Thần Kỳ Liên Xạ", "Rút từ túi 4 chiều phóng 3 bánh rán Dorayaki năng lượng", 32, 8.5, 0.58, 0.46, 0.18, 0.08, 3, 3, 6, 5200, 8, 5),
                    ult("dor_u", "Đại Pháo Thế Kỷ 22", "Mở Cánh Cửa Thần Kỳ khai hỏa đại pháo ánh sáng xuyên toàn sân", SkillDelivery.BEAM, 244, 9.6, 1.25, 0.0, 0.60, 0.24, 6, 5, 10, 13)),

            fighter("skin_chiikawa", "s9", "Chiikawa Usagi", FighterArchetype.ASSASSIN,
                    "Chiến Binh Thảo Phạt Yaha", ElementVfx.GOLDEN_SPIN, "#facc15", "#fef3c7", 955, 1.04, 0.27, 0.50,
                    melee("chi_n", "Gậy Nổ & Chĩa Thảo Phạt", "Múa gậy vàng hai đầu kết hợp chĩa Sasumata siêu tăng động", 33, 1.90, 0.82, 0.24, 0.08, 1, 2, 3, 15, 4),
                    dash("chi_s1", "Cú Đạp Thỏ Ura!", "Nhào lộn trên không phóng thẳng hai chân đạp văng mục tiêu", 86, 2.9, 0.90, 0.70, 0.38, 0.20, 1, 4, 5, 3900, 21, 8),
                    aoe("chi_s2", "Tiếng Hét Yaha!!", "Hét vang sóng âm vàng rực đẩy bật mọi kẻ áp sát", 84, 2.8, 1.38, 0.0, 0.48, 0.24, 2, 3, 5, 4700, 21, 8),
                    ult("chi_u", "Đại Thảo Phạt Hỗn Loạn", "Xoay tít gậy vàng gọi cơn mưa sao băng Yaha dội khắp sân", SkillDelivery.METEOR, 226, 7.6, 2.0, 0.0, 0.52, 0.34, 5, 5, 10, 13)),

            fighter("skin_santa", "s7", "Ông Già Noel", FighterArchetype.TANK,
                    "Hiệp Sĩ Đêm Tuyết", ElementVfx.FROST_CRIMSON, "#f87171", "#fef2f2", 1160, 1.00, 0.20, 0.42,
                    melee("san_n", "Bao Quà Nặng Ký", "Chuỗi quật bao quà đỏ kết hợp cú giậm bốt tuyết uy lực", 40, 2.15, 0.95, 0.34, 0.10, 2, 2, 5, 15, 6),
                    proj("san_s1", "Ném Hộp Quà Bất Ngờ", "Ném hộp quà giáng sinh nổ tung mảnh băng tuyết", 90, 8.2, 0.80, 0.44, 0.30, 0.16, 3, 2, 6, 4600, 22, 8),
                    heal("san_s2", "Chuông Tuyết Chữa Lành", "Hồi 110 HP khi rung chuông vàng và tỏa sóng băng đẩy lui", 60, 2.8, 1.40, 0.0, 0.42, 0.18, 3, 3, 6, 7500, 18, 110, 7),
                    ult("san_u", "Bão Tuyết Bắc Cực", "Rung song chuông gọi cơn bão băng khổng lồ khắp sàn đấu", SkillDelivery.AOE_BURST, 254, 4.2, 2.2, 0.0, 0.58, 0.32, 6, 5, 11, 14)),

            fighter("skin_shizuka", "s10", "Shizuka", FighterArchetype.MAGE,
                    "Giai Điệu Hoa Anh Đào", ElementVfx.ROSE_WAVE, "#f472b6", "#fdf2f8", 980, 1.00, 0.23, 0.46,
                    melee("shi_n", "Khúc Vĩ Cầm Mùa Xuân", "Kéo cung vĩ cầm thanh thoát kết hợp xoay ba-lê duyên dáng", 34, 2.00, 0.82, 0.25, 0.08, 1, 2, 4, 15, 5),
                    proj("shi_s1", "Âm Ba Vĩ Cầm", "Kéo nốt cao chấn động phóng chùm nốt nhạc hồng xuyên gió", 86, 8.8, 0.72, 0.50, 0.24, 0.10, 2, 2, 5, 4100, 22, 7),
                    heal("shi_s2", "Hương Hoa Dịu Êm", "Hồi 105 HP trong làn hoa đào ấm áp và đẩy lùi kẻ áp sát", 58, 3.0, 1.50, 0.0, 0.40, 0.16, 3, 3, 6, 7400, 18, 105, 7),
                    ult("shi_u", "Bản Giao Hưởng Anh Đào", "Độc tấu vĩ cầm triệu hồi luồng bão hoa đào quét dọc sân đấu", SkillDelivery.BEAM, 244, 9.2, 1.35, 0.0, 0.52, 0.24, 5, 5, 10, 12)),

            fighter("skin_gian", "s12", "Chaien", FighterArchetype.TANK,
                    "Thủ Lĩnh Bóng Chày Jaian", ElementVfx.SONIC_AMBER, "#fb923c", "#a855f7", 1200, 1.04, 0.20, 0.43,
                    melee("gia_n", "Đấm Thép & Gậy Home-Run", "Cú móc tay sắt nối pha vung gậy bóng chày Jaian cực nặng", 41, 2.10, 0.95, 0.38, 0.12, 2, 2, 5, 15, 7),
                    dash("gia_s1", "Cú Húc Bạo Chúa", "Gồng vai lao thẳng nghiền ép mọi vật cản phía trước", 94, 2.7, 1.00, 0.60, 0.50, 0.22, 2, 4, 6, 4700, 24, 10),
                    aoe("gia_s2", "Giọng Hát Kinh Hoàng", "Cầm micro ngân vang gây sóng âm choáng váng diện rộng", 88, 3.2, 1.60, 0.0, 0.46, 0.24, 3, 3, 6, 5400, 22, 11),
                    ult("gia_u", "Siêu Liveshow Chaien", "Song loa đại nhạc hội bùng nổ chấn động âm thanh hủy diệt", SkillDelivery.AOE_BURST, 254, 4.1, 2.15, 0.0, 0.66, 0.34, 6, 5, 11, 15)),

            fighter("skin_suneo", "s13", "Xêkô", FighterArchetype.RANGER,
                    "Thiếu Gia Công Nghệ RC", ElementVfx.TEAL_DRONE, "#0ea5e9", "#15803d", 990, 1.02, 0.25, 0.47,
                    melee("sun_n", "Điều Khiển Chiến Thuật", "Ăng-ten điều khiển phối hợp drone hộ vệ quét tầm trung", 33, 2.05, 0.80, 0.26, 0.08, 1, 2, 3, 15, 4),
                    multi("sun_s1", "Phi Đội Trực Thăng RC", "Ra lệnh quad-drone bắn liên hoàn 3 tia đạn năng lượng", 31, 8.8, 0.56, 0.50, 0.18, 0.07, 2, 3, 5, 4500, 8, 5),
                    dash("sun_s2", "Động Cơ Phản Lực RC", "Kích hoạt phản lực lướt nhanh né đòn và phản kích chớp nhoáng", 84, 2.8, 0.85, 0.68, 0.36, 0.16, 1, 3, 5, 4600, 21, 7),
                    ult("sun_u", "Pháo Laser Binh Đoàn Thép", "Triệu hồi hỏa lực robot điều khiển bắn chùm laser xuyên sân", SkillDelivery.BEAM, 242, 9.5, 1.20, 0.0, 0.55, 0.22, 5, 5, 10, 12)),

            fighter("skin_dekisugi", "s14", "Dekisugi", FighterArchetype.SWORDSMAN,
                    "Học Bá Toàn Năng", ElementVfx.EMERALD_BLADE, "#4ade80", "#1e293b", 1030, 1.03, 0.24, 0.47,
                    melee("dek_n", "Kiếm Pháp Hình Học", "Đường kiếm thước ngọc chuẩn xác theo tỷ lệ vàng", 36, 2.15, 0.86, 0.26, 0.08, 1, 2, 4, 15, 5),
                    dash("dek_s1", "Định Lý Đường Chéo", "Lướt chém chéo siêu tốc cắt qua khoảng trống phòng ngự", 90, 2.9, 0.92, 0.66, 0.38, 0.18, 2, 3, 5, 4400, 22, 8),
                    proj("dek_s2", "Quả Cầu Thiên Văn", "Phóng cầu quang học quỹ đạo sao từ bách khoa toàn thư", 86, 8.9, 0.72, 0.52, 0.26, 0.12, 2, 2, 5, 4700, 21, 7),
                    ult("dek_u", "Lăng Kính Điểm 100", "Hội tụ tri thức khai hỏa tia laser lục bảo cắt ngang võ đài", SkillDelivery.BEAM, 242, 9.6, 1.25, 0.0, 0.56, 0.24, 5, 5, 10, 13)),

            fighter("skin_pikachu", "s15", "Pikachu", FighterArchetype.ASSASSIN,
                    "Chuột Điện Kanto", ElementVfx.LIGHTNING, "#facc15", "#ef4444", 950, 1.05, 0.27, 0.50,
                    melee("pik_n", "Đuôi Sắt & Tia Lửa", "Chuỗi húc tia lửa nối cú lộn dọc Đuôi Sắt sắc bén", 33, 1.95, 0.82, 0.25, 0.08, 1, 2, 3, 15, 4),
                    proj("pik_s1", "Quả Cầu Điện", "Tích cầu điện cao áp ở chóp đuôi rồi quật phóng cực nhanh", 86, 8.9, 0.74, 0.58, 0.28, 0.12, 2, 2, 4, 4100, 21, 8),
                    dash("pik_s2", "Điện Quang Nhất Thiểm", "Bọc chớp vàng cao áp lao xuyên mục tiêu trong tích tắc", 90, 3.1, 0.92, 0.74, 0.42, 0.18, 1, 4, 5, 4600, 22, 9),
                    ult("pik_u", "Điện 10 Vạn Volt", "Bật cao phóng cột sấm sét 10 vạn Volt giáng thẳng xuống đối thủ", SkillDelivery.METEOR, 225, 8.0, 1.95, 0.0, 0.58, 0.34, 5, 5, 9, 13)),

            fighter("skin_kirby", "s16", "Kirby", FighterArchetype.MAGE,
                    "Chiến Binh Đũa Sao Hồng", ElementVfx.STAR_PINK, "#f472b6", "#fde047", 1010, 1.03, 0.24, 0.49,
                    melee("kir_n", "Vũ Điệu Đũa Sao", "Vung Đũa Sao lấp lánh nối cú đá chân đỏ đáng yêu", 35, 1.95, 0.88, 0.26, 0.08, 1, 2, 4, 15, 5),
                    multi("kir_s1", "Phóng Sao Tam Liên", "Phồng má vung Đũa Sao bắn 3 ngôi sao vàng xoay tít", 31, 8.4, 0.62, 0.46, 0.20, 0.08, 2, 3, 5, 4500, 8, 5),
                    aoe("kir_s2", "Xoáy Lốc Sao Băng", "Xoay tròn tốc độ cao tạo lốc sao hồng đẩy văng đối phương", 88, 2.9, 1.45, 0.0, 0.46, 0.22, 2, 3, 5, 4900, 22, 9),
                    ult("kir_u", "Siêu Tân Tinh Vũ Trụ", "Bay vút lên không gọi mưa đại tinh cầu hồng vàng rực rỡ", SkillDelivery.METEOR, 228, 7.8, 2.1, 0.0, 0.56, 0.34, 5, 5, 10, 13)),

            fighter("skin_mario", "s17", "Mario", FighterArchetype.MELEE,
                    "Siêu Sao Vương Quốc Nấm", ElementVfx.FIRE_RED, "#ef4444", "#2563eb", 1060, 1.03, 0.24, 0.49,
                    melee("mar_n", "Quyền Cước Siêu Sao", "Chuỗi đấm Jab-Cross nối cú đá xoay Smash kinh điển", 36, 2.00, 0.86, 0.30, 0.10, 1, 2, 4, 15, 5),
                    proj("mar_s1", "Cầu Lửa Hoa Lửa", "Vung tay ném quả cầu lửa xoay rực cháy bay dọc sân đấu", 86, 8.6, 0.72, 0.50, 0.28, 0.12, 2, 2, 5, 4300, 22, 7),
                    dash("mar_s2", "Cú Đấm Xu Vàng", "Bật nhảy đấm móc vút lên trời làm văng đồng xu vàng rực", 94, 2.6, 0.96, 0.56, 0.38, 0.32, 2, 4, 6, 5000, 22, 10),
                    ult("mar_u", "Hỏa Long Siêu Cấp", "Tụ song cầu lửa phóng đôi rồng lửa xoáy kép quét sạch võ đài", SkillDelivery.BEAM, 242, 9.4, 1.30, 0.0, 0.58, 0.26, 5, 5, 10, 13)),

            fighter("skin_toad", "s18", "Toad", FighterArchetype.ASSASSIN,
                    "Hộ Vệ Nấm Lanh Lẹ", ElementVfx.SPORE_CORAL, "#fb7185", "#ffffff", 965, 1.01, 0.26, 0.49,
                    melee("toa_n", "Liên Đấm & Húc Mũ Nấm", "Đấm liên hoàn tốc độ nối cú húc mũ nấm đàn hồi cực nhanh", 33, 1.90, 0.84, 0.26, 0.09, 1, 2, 3, 15, 4),
                    aoe("toa_s1", "Phun Bào Tử Phản Kích", "Bung tán mây bào tử hộ vệ đẩy bật kẻ địch xung quanh", 86, 2.8, 1.40, 0.0, 0.40, 0.20, 2, 3, 5, 4300, 22, 9),
                    heal("toa_s2", "Nấm Xanh 1-UP", "Hồi 100 HP nhờ Nấm 1-UP phát sáng và tạo xung kích đẩy lùi", 56, 2.6, 1.35, 0.0, 0.38, 0.16, 3, 3, 6, 7500, 18, 100, 7),
                    ult("toa_u", "Mưa Sao Đội Trưởng Toad", "Nhào lộn tung mưa ngôi sao và bào tử bộc phá khắp chiến trường", SkillDelivery.METEOR, 230, 7.6, 2.0, 0.0, 0.52, 0.30, 5, 5, 10, 12)),

            fighter("skin_jigglypuff", "s19", "Jigglypuff", FighterArchetype.MAGE,
                    "Ca Sĩ Bút Lông Hồng", ElementVfx.LULLABY_PINK, "#f9a8d4", "#0ea5e9", 1010, 1.01, 0.23, 0.48,
                    melee("jig_n", "Liên Hoàn Tát Yêu", "Chuỗi vỗ tay mềm mại kết thúc bằng cú gõ micro bút lông", 34, 1.95, 0.84, 0.24, 0.08, 1, 2, 4, 17, 5),
                    aoe("jig_s1", "Khúc Hát Ru Ngủ", "Ngân nga giai điệu ru ngủ làm tê liệt kẻ địch áp sát", 82, 3.2, 1.55, 0.0, 0.34, 0.16, 3, 3, 5, 5000, 24, 14),
                    dash("jig_s2", "Lăn Tròn Siêu Tốc", "Cuộn tròn xoay tít trên mặt sàn lao thẳng húc bật mục tiêu", 92, 2.9, 0.96, 0.64, 0.44, 0.20, 2, 4, 5, 4600, 22, 9),
                    ult("jig_u", "Thanh Âm Phồng Má", "Phồng to giận dữ, bùng nổ sóng âm siêu thanh chấn động võ đài", SkillDelivery.AOE_BURST, 254, 4.0, 2.1, 0.0, 0.58, 0.34, 5, 5, 10, 15)),

            fighter("skin_gengar", "s20", "Gengar", FighterArchetype.ASSASSIN,
                    "Bóng Ma Tinh Nghịch", ElementVfx.SHADOW_VIOLET, "#a78bfa", "#f87171", 970, 1.06, 0.26, 0.48,
                    melee("gen_n", "Đấm & Vuốt Bóng Ma", "Chuỗi đấm bóng tối và vuốt hắc ám từ nụ cười ma quái", 35, 2.05, 0.86, 0.26, 0.08, 1, 2, 4, 15, 5),
                    proj("gen_s1", "Quả Cầu Bóng Tối", "Tụ cầu năng lượng hư không tím sẫm ném xuyên màn đêm", 86, 8.8, 0.78, 0.50, 0.30, 0.12, 2, 2, 5, 4400, 22, 8),
                    dash("gen_s2", "Tiềm Ảnh Tập Kích", "Tan vào bóng đen dưới mặt sàn rồi trồi lên chém úp bất ngờ", 92, 3.1, 0.94, 0.72, 0.40, 0.20, 2, 4, 5, 5000, 22, 10),
                    ult("gen_u", "Thực Mộng Hắc Ám", "Hóa khổng lồ nuốt trọn không gian bằng vụ nổ ác mộng tím đỏ", SkillDelivery.AOE_BURST, 244, 4.0, 2.15, 0.0, 0.62, 0.34, 5, 5, 10, 14)),

            fighter("skin_psyduck", "s21", "Psyduck", FighterArchetype.MAGE,
                    "Vịt Ngơ Siêu Niệm Lực", ElementVfx.PSYCHIC_GOLD, "#fde047", "#38bdf8", 1020, 1.03, 0.22, 0.45,
                    melee("psy_n", "Cào Loạn Hoảng Hốt", "Nhắm tịt mắt vung vuốt cào liên hồi đầy bất ngờ", 35, 1.95, 0.84, 0.26, 0.09, 1, 2, 4, 15, 5),
                    proj("psy_s1", "Tia Sóng Niệm Lực", "Ôm đầu phóng vòng sóng ngoại cảm làm nhiễu loạn đối thủ", 88, 8.6, 0.76, 0.48, 0.32, 0.14, 2, 2, 5, 4400, 22, 9),
                    aoe("psy_s2", "Đau Đầu Bộc Phát", "Cơn nhức đầu chạm đỉnh kích nổ vòm tâm linh 360 độ gây choáng", 92, 3.3, 1.65, 0.0, 0.48, 0.26, 3, 3, 6, 5300, 24, 13),
                    ult("psy_u", "Thức Tỉnh Ngoại Cảm", "Lơ lửng mắt sáng xanh, giáng bão thiên lôi tâm linh xuống sàn đấu", SkillDelivery.METEOR, 230, 8.0, 2.15, 0.0, 0.56, 0.34, 5, 5, 10, 14)),

            fighter("skin_squirtle", "s22", "Squirtle", FighterArchetype.RANGER,
                    "Thủ Lĩnh Đội Quân Rùa", ElementVfx.WATER_OCEAN, "#38bdf8", "#a16207", 1060, 1.01, 0.23, 0.46,
                    melee("squ_n", "Đuôi Nước Liên Hoàn", "Chuỗi chưởng nước nối cú quật đuôi xoáy sóng biển", 35, 1.95, 0.86, 0.28, 0.09, 1, 2, 4, 15, 5),
                    proj("squ_s1", "Súng Nước Cao Áp", "Nén hơi phun luồng đạn nước xoáy áp suất cao tầm xa", 88, 9.0, 0.74, 0.54, 0.30, 0.10, 2, 2, 5, 4200, 22, 8),
                    dash("squ_s2", "Rút Mai Xoay Tốc", "Rút vào mai rùa xoay tít như đĩa nước húc văng đối phương", 90, 2.9, 0.96, 0.62, 0.44, 0.20, 2, 4, 6, 4800, 22, 9),
                    ult("squ_u", "Đại Thủy Pháo", "Đeo kính râm Đội Quân Squirtle, khai hỏa đại hồng thủy xuyên sân", SkillDelivery.BEAM, 246, 9.8, 1.38, 0.0, 0.64, 0.24, 5, 5, 10, 13)),

            fighter("skin_snorlax", "s23", "Snorlax", FighterArchetype.TANK,
                    "Hộ Pháp Ngủ Ngày", ElementVfx.EARTH_TEAL, "#2dd4bf", "#fef3c7", 1190, 1.00, 0.19, 0.42,
                    melee("sno_n", "Đấm Ngàn Cân", "Chuỗi vả tay sumo kết hợp húc bụng ngàn cân uy lực", 42, 2.20, 1.00, 0.40, 0.12, 2, 2, 5, 15, 7),
                    aoe("sno_s1", "Đè Bẹp Toàn Thân", "Nhảy cao dập cả thân hình đồ sộ tạo địa chấn hất tung", 96, 3.4, 1.75, 0.0, 0.52, 0.28, 3, 4, 6, 5100, 24, 12),
                    heal("sno_s2", "Ngủ Ngon Hồi Phục", "Hồi 125 HP khi nằm ngáy thư thái và bật sóng đẩy kẻ tới gần", 54, 2.8, 1.45, 0.0, 0.38, 0.16, 4, 3, 7, 8000, 18, 125, 7),
                    ult("sno_u", "Bánh Kếp Nghiền Nát", "Bừng tỉnh bật tung lên không rồi giáng cú đập thiên thạch rung chuyển võ đài", SkillDelivery.AOE_BURST, 258, 4.3, 2.3, 0.0, 0.66, 0.36, 6, 5, 11, 15)),

            fighter("skin_sakura", "s3", "Chibi Maid Lam", FighterArchetype.SWORDSMAN,
                    "Kiếm Khách Rút Kiếm Iaido", ElementVfx.AZURE_SWORD, "#60a5fa", "#eff6ff", 1010, 1.05, 0.25, 0.48,
                    melee("sak_n", "Bạt Đao Ánh Lam", "Rút katana từ bao kiếm xanh thực hiện chuỗi chém Battōjutsu", 36, 2.20, 0.90, 0.27, 0.09, 1, 2, 4, 15, 5),
                    dash("sak_s1", "Nguyệt Ảnh Trảm", "Lướt chớp ánh lam chém xuyên qua phòng ngự đối phương", 90, 3.0, 0.96, 0.68, 0.40, 0.20, 2, 4, 5, 4400, 22, 9),
                    proj("sak_s2", "Kiếm Khí Lam Băng", "Phóng lưỡi trăng kiếm gió cắt ngang màn hình", 84, 9.0, 0.78, 0.54, 0.28, 0.12, 2, 2, 5, 4800, 21, 7),
                    ult("sak_u", "Thiên Lam Loạn Vũ", "Bão kiếm ánh lam kèm cánh hoa băng bùng nổ toàn chiến trường", SkillDelivery.BEAM, 238, 9.6, 1.32, 0.0, 0.60, 0.26, 5, 5, 10, 13)),

            fighter("skin_witch", "s11", "Phù Thủy Nhí", FighterArchetype.MAGE,
                    "Học Giả Ma Pháp Cổ Ngữ", ElementVfx.ARCANE_PURPLE, "#a78bfa", "#ede9fe", 970, 1.06, 0.23, 0.47,
                    melee("wit_n", "Trượng Nguyệt Quang", "Vung trượng trăng khuyết cùng sách phép cổ ngữ lơ lửng", 34, 2.05, 0.85, 0.24, 0.08, 1, 2, 4, 16, 5),
                    multi("wit_s1", "Tam Ấn Hư Không", "Mở sách cổ ngữ phóng 3 ấn ma pháp tím truy đuổi", 31, 9.0, 0.60, 0.50, 0.20, 0.09, 2, 3, 5, 4600, 8, 5),
                    aoe("wit_s2", "Vòng Tròn Cổ Ngữ", "Cắm trượng xuống đất kích nổ ma trận cổ ngữ tím diện rộng", 90, 3.2, 1.65, 0.0, 0.46, 0.26, 3, 3, 6, 5200, 22, 11),
                    ult("wit_u", "Mưa Sao Băng Huyền Bí", "Bay cao ngâm chú gọi bão thiên thạch tím dội khắp sân đấu", SkillDelivery.METEOR, 225, 8.2, 2.2, 0.0, 0.58, 0.36, 6, 5, 10, 14)),

            fighter("skin_cat", "s4", "Mèo Đêm", FighterArchetype.ASSASSIN,
                    "Song Trảo Ánh Trăng", ElementVfx.MOON_SILVER, "#94a3b8", "#e2e8f0", 950, 1.06, 0.27, 0.50,
                    melee("cat_n", "Song Trảo Ảnh Đêm", "Combo cào chữ X tốc độ cao nhất trong 24 đấu sĩ", 33, 1.95, 0.84, 0.24, 0.08, 1, 2, 3, 15, 4),
                    dash("cat_s1", "Bước Nhảy Màn Đêm", "Lướt săn mồi tốc độ chém chí mạng dưới ánh trăng bạc", 90, 3.2, 0.92, 0.76, 0.40, 0.20, 1, 4, 5, 4100, 22, 9),
                    multi("cat_s2", "Phi Tiêu Trăng Khuyết", "Nhảy xoay phóng 3 ám khí bạc song song tầm xa", 30, 8.8, 0.58, 0.56, 0.18, 0.08, 2, 2, 5, 4800, 8, 5),
                    ult("cat_u", "Ám Sát Trăng Rằm", "Múa song trảo ánh trăng tạo vòng chém hủy diệt diện rộng", SkillDelivery.AOE_BURST, 242, 3.9, 2.05, 0.0, 0.62, 0.32, 4, 5, 9, 14)),

            fighter("skin_astro", "s6", "Phi Hành Gia", FighterArchetype.RANGER,
                    "Chiến Binh Quỹ Đạo", ElementVfx.SOLAR_PLASMA, "#fb923c", "#e2e8f0", 1060, 1.02, 0.22, 0.49,
                    melee("ast_n", "Đấm Phản Lực Không Gian", "Cú đấm hợp kim trọng lực thấp nối móc đẩy phản lực", 36, 2.05, 0.88, 0.30, 0.10, 1, 2, 4, 15, 5),
                    proj("ast_s1", "Pháo Nhiệt Hạch", "Khai hỏa súng Plasma cam phóng đạn nhiệt hạch xuyên gió", 90, 9.2, 0.76, 0.55, 0.30, 0.12, 2, 2, 5, 4400, 22, 8),
                    aoe("ast_s2", "Đảo Chiều Trọng Lực", "Bật xung không trọng lực hất tung mọi kẻ đứng gần", 86, 3.1, 1.55, 0.0, 0.44, 0.32, 2, 3, 5, 5000, 22, 10),
                    ult("ast_u", "Pháo Vệ Tinh Mặt Trời", "Nạp năng lượng khai hỏa chùm tia plasma cực đại từ quỹ đạo", SkillDelivery.BEAM, 244, 9.8, 1.35, 0.0, 0.62, 0.28, 5, 5, 10, 13)),

            fighter("skin_librarian", "s1", "Bạn Mọt Sách", FighterArchetype.RANGER,
                    "Thiện Xạ Kính Tròn", ElementVfx.SLINGSHOT_GOLD, "#facc15", "#1e3a8a", 1000, 1.03, 0.23, 0.46,
                    melee("lib_n", "Phản Đòn Bìa Cứng", "Đỡ sách giáo khoa nối cú đá nhanh tích năng lượng tốt", 34, 2.00, 0.84, 0.25, 0.08, 1, 2, 4, 16, 5),
                    multi("lib_s1", "Thiện Xạ Bách Phát", "Rút súng tia chớp trong 0,1 giây bắn 3 phát chuẩn xác tuyệt đối", 31, 9.1, 0.56, 0.58, 0.20, 0.08, 2, 2, 5, 4400, 8, 5),
                    proj("lib_s2", "Đèn Pin Thu Nhỏ", "Chiếu luồng sóng Đèn Pin Thu Nhỏ cường độ cao ép lùi đối thủ", 88, 9.0, 0.78, 0.50, 0.30, 0.14, 2, 2, 5, 4800, 22, 8),
                    ult("lib_u", "Xạ Thủ Ngân Hà", "Song súng thiện xạ gọi mưa sao băng ánh vàng dội khắp võ đài", SkillDelivery.METEOR, 228, 8.2, 2.1, 0.0, 0.56, 0.32, 5, 5, 10, 13)),

            fighter("skin_barista", "s2", "Barista Cà Phê", FighterArchetype.MELEE,
                    "Bậc Thầy Espresso", ElementVfx.ESPRESSO_AMBER, "#d97706", "#fef3c7", 1050, 1.01, 0.23, 0.46,
                    melee("bar_n", "Song Khí Bình Pha", "Vung bình đánh sữa và portafilter nối cú đá xoay Capoeira", 37, 2.05, 0.88, 0.29, 0.10, 1, 2, 4, 15, 5),
                    proj("bar_s1", "Tia Hơi Nước Áp Suất", "Phóng luồng hơi espresso nóng hổi quét ngang tầm xa", 86, 8.6, 0.76, 0.52, 0.30, 0.12, 2, 2, 5, 4300, 22, 8),
                    heal("bar_s2", "Ly Latte Tỉnh Táo", "Hồi 100 HP với ly Latte thơm ấm và tỏa sóng nhiệt đẩy lui", 58, 2.8, 1.40, 0.0, 0.42, 0.18, 3, 3, 6, 7400, 18, 100, 7),
                    ult("bar_u", "Bão Lốc Espresso", "Xoay vòng tạo lốc nhiệt năng cà phê đậm đặc cực đại", SkillDelivery.AOE_BURST, 250, 3.9, 2.05, 0.0, 0.58, 0.30, 5, 5, 10, 13)),

            fighter("skin_bear", "s5", "Yêu Tinh Rừng Xanh", FighterArchetype.TANK,
                    "Hộ Vệ Cổ Thụ", ElementVfx.NATURE_GREEN, "#4ade80", "#fef3c7", 1150, 1.01, 0.21, 0.44,
                    melee("bea_n", "Trượng Rễ Cổ Thụ", "Đường trượng rừng già vững chãi kết hợp cú đạp đẩy lui", 39, 2.15, 0.92, 0.34, 0.10, 2, 2, 5, 15, 6),
                    aoe("bea_s1", "Rễ Gai Trồi Lên", "Cắm trượng xuống đất triệu hồi rễ gai đánh bật đối thủ", 90, 3.2, 1.60, 0.0, 0.44, 0.28, 3, 3, 5, 4800, 22, 11),
                    heal("bea_s2", "Nhựa Sống Rừng Già", "Hồi 115 HP từ sinh khí cổ thụ và hất văng kẻ áp sát", 56, 2.8, 1.45, 0.0, 0.40, 0.18, 3, 3, 6, 7600, 18, 115, 7),
                    ult("bea_u", "Thịnh Nộ Đại Ngàn", "Bùng nổ bão sinh mệnh xanh rực quét sạch toàn chiến trường", SkillDelivery.AOE_BURST, 252, 4.2, 2.2, 0.0, 0.62, 0.32, 6, 5, 11, 14))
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
