package com.lofi.studyroombackend.config;

import com.lofi.studyroombackend.entity.BadgeEntity;
import com.lofi.studyroombackend.entity.CharacterItemEntity;
import com.lofi.studyroombackend.entity.RoomEntity;
import com.lofi.studyroombackend.entity.enums.CharacterItemCategory;
import com.lofi.studyroombackend.entity.enums.ItemRarity;
import com.lofi.studyroombackend.entity.enums.RoomVisibility;
import com.lofi.studyroombackend.repository.BadgeRepository;
import com.lofi.studyroombackend.repository.CharacterItemRepository;
import com.lofi.studyroombackend.repository.RoomRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.CommandLineRunner;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

import java.util.Set;

// Nạp dữ liệu mẫu mỗi lần app khởi động (CommandLineRunner: Spring gọi run() sau khi app khởi động xong).
// Không có Flyway nên seed bằng code. Mỗi dòng đều kiểm tra "đã có chưa" -> restart bao nhiêu lần cũng không trùng.
@Component
public class DataSeeder implements CommandLineRunner {

    private static final Set<String> LEGACY_SCENE_KEYS = Set.of(
            "/room-assets/rainy.jpg",
            "/room-assets/autumn.png",
            "/room-assets/midnight.png",
            "/room-assets/sunset.jpg",
            "/room-assets/bg.png"
    );

    private final RoomRepository roomRepository;
    private final BadgeRepository badgeRepository;
    private final CharacterItemRepository characterItemRepository;
    private final JdbcTemplate jdbcTemplate;

    @Autowired
    public DataSeeder(RoomRepository roomRepository,
                      BadgeRepository badgeRepository,
                      CharacterItemRepository characterItemRepository,
                      JdbcTemplate jdbcTemplate) {
        this.roomRepository = roomRepository;
        this.badgeRepository = badgeRepository;
        this.characterItemRepository = characterItemRepository;
        this.jdbcTemplate = jdbcTemplate;
    }

    public DataSeeder(RoomRepository roomRepository,
                      BadgeRepository badgeRepository,
                      CharacterItemRepository characterItemRepository) {
        this(roomRepository, badgeRepository, characterItemRepository, null);
    }

    public DataSeeder(RoomRepository roomRepository, BadgeRepository badgeRepository) {
        this(roomRepository, badgeRepository, null, null);
    }

    @Override
    public void run(String... args) {
        // 6 phòng public mẫu — mỗi phòng gắn 1 ảnh không gian riêng biệt trong /room-assets/.
        seedPublicRoom("Cozy Café", "Café", 16, "/room-assets/rainy.jpg",
                "Một góc quán cà phê ấm cúng với tiếng nhạc jazz êm dịu và hương cà phê thơm ngát.");
        seedPublicRoom("Sakura Garden", "Nature", 12, "/room-assets/sakura-garden.jpg",
                "Cánh hoa anh đào rơi nhẹ trên con đường vắng lặng. Thanh bình và thư thái.");
        seedPublicRoom("Space Station", "Gaming", 24, "/room-assets/space-station.jpg",
                "Trạm vũ trụ trong màn đêm tĩnh mịch, không gian lý tưởng cho các game thủ tập trung.");
        seedPublicRoom("Study Corner", "Study", 10, "/room-assets/study-corner.jpg",
                "Bàn học ngăn nắp với ánh đèn vàng dịu nhẹ, thích hợp cho những buổi học sâu.");
        seedPublicRoom("Sunset Lounge", "Chill", 20, "/room-assets/sunset.jpg",
                "Bầu trời hoàng hôn rực rỡ, những giai điệu lo-fi chill và những câu chuyện nhẹ nhàng.");
        seedPublicRoom("Forest Hideaway", "Nature", 10, "/room-assets/autumn.png",
                "Một căn nhà gỗ nhỏ ẩn mình giữa rừng cây lá đỏ mùa thu yên tĩnh.");

        // Seed bộ huy hiệu chuẩn (TSK-26) - idempotent theo mã code.
        seedBadge("FIRST_STEP", "First Step", "Hoàn thành phiên học đầu tiên",
                "sprout", "COMPLETED_SESSIONS", 1);
        seedBadge("STUDY_HABIT", "Study Habit", "Hoàn thành 10 phiên học",
                "book-open", "COMPLETED_SESSIONS", 10);
        seedBadge("ON_FIRE", "On Fire", "Duy trì chuỗi học 7 ngày liên tiếp",
                "flame", "STREAK_DAYS", 7);
        seedBadge("NIGHT_OWL", "Night Owl", "Hoàn thành phiên học trong khung giờ 00:00–04:59",
                "moon", "NIGHT_OWL_SESSION", 1);
        seedBadge("SPEED_RUNNER", "Speed Runner", "Hoàn thành 10 phiên học trong cùng một ngày",
                "zap", "DAILY_COMPLETED_SESSIONS", 10);
        seedBadge("FOCUS_MASTER", "Focus Master", "Tích lũy tổng cộng 600 phút (10 giờ) tập trung",
                "award", "TOTAL_STUDY_MINUTES", 600);

        if (characterItemRepository != null) {
            ensureCharacterCategoryConstraint();
            seedCharacterCatalog();
        }
    }

    private void ensureCharacterCategoryConstraint() {
        if (jdbcTemplate == null) {
            return;
        }
        try {
            jdbcTemplate.execute("ALTER TABLE character_items DROP CONSTRAINT IF EXISTS character_items_category_check");
            jdbcTemplate.execute(
                    "ALTER TABLE character_items ADD CONSTRAINT character_items_category_check " +
                    "CHECK (category IN ('SKIN','HEADGEAR','OUTFIT','ACCESSORY','BODY_TONE','AURA','AVATAR_FRAME'))");
        } catch (Exception ignored) {
            // Non-PostgreSQL or restricted DDL environments can skip safely.
        }
    }

    private void seedCharacterCatalog() {
        int order = 1;
        // Featured outfits
        seedCharacterItem("skin_librarian", "s1", "Bạn mọt sách",
                "Áo len nâu và kính tròn cho những giờ đọc sách.",
                CharacterItemCategory.SKIN, ItemRarity.COMMON, 1200, false, true, "p1:h0:o2:a1:u0", order++);
        seedCharacterItem("skin_barista", "s2", "Bạn pha cà phê",
                "Mũ nồi nâu, tạp dề và một ly cà phê nóng.",
                CharacterItemCategory.SKIN, ItemRarity.COMMON, 1600, false, true, "p0:h3:o3:a4:u0", order++);
        seedCharacterItem("skin_sakura", "s3", "Bé Hoa Đào",
                "Áo khoác hồng, sách bìa xanh và những cánh hoa đào.",
                CharacterItemCategory.SKIN, ItemRarity.RARE, 2000, false, true, "p3:h0:o4:a6:u2", order++);
        seedCharacterItem("skin_cat", "s4", "Mèo mun",
                "Tai mèo đen và khăn len đỏ trên nền áo xanh xám.",
                CharacterItemCategory.SKIN, ItemRarity.RARE, 2400, false, true, "p0:h4:o5:a2:u1", order++);
        seedCharacterItem("skin_bear", "s5", "Gấu nâu",
                "Mũ tai gấu, ba lô nhỏ và đàn đom đóm vàng.",
                CharacterItemCategory.SKIN, ItemRarity.RARE, 2800, false, true, "p1:h5:o6:a3:u3", order++);
        seedCharacterItem("skin_astro", "s6", "Phi hành gia",
                "Bộ đồ vũ trụ, mũ kính và đôi cánh pha lê.",
                CharacterItemCategory.SKIN, ItemRarity.LEGENDARY, 3600, false, true, "p4:h6:o7:a5:u4", order++);

        seedCharacterItem("skin_santa", "s7", "Ông Già Noel",
                "Mũ đỏ chóp bông, áo viền trắng và bộ râu bạc của Ông Già Noel.",
                CharacterItemCategory.SKIN, ItemRarity.LEGENDARY, 3200, false, true, "p1:h8:o9:a7:u3", order++);

        // Body Tones
        seedCharacterItem("tone_porcelain", "p0", "Trắng sứ", "Màu trắng sáng như sứ.",
                CharacterItemCategory.BODY_TONE, ItemRarity.COMMON, 0, true, false, null, order++);
        seedCharacterItem("tone_cream", "p1", "Kem ấm", "Sắc kem vani nhẹ nhàng, hợp ánh đèn bàn học.",
                CharacterItemCategory.BODY_TONE, ItemRarity.COMMON, 150, false, false, null, order++);
        seedCharacterItem("tone_sky", "p2", "Xanh da trời", "Màu xanh nhạt như bầu trời.",
                CharacterItemCategory.BODY_TONE, ItemRarity.COMMON, 200, false, false, null, order++);
        seedCharacterItem("tone_mochi", "p3", "Hồng phấn", "Màu hồng nhạt như cánh hoa đào.",
                CharacterItemCategory.BODY_TONE, ItemRarity.RARE, 350, false, false, null, order++);
        seedCharacterItem("tone_starlight", "p4", "Tím nhạt", "Màu tím pha chút xanh.",
                CharacterItemCategory.BODY_TONE, ItemRarity.RARE, 450, false, false, null, order++);

        // Headgear
        seedCharacterItem("hat_hair", "h0", "Tóc mái gọn", "Kiểu tóc mái tối giản gọn gàng.",
                CharacterItemCategory.HEADGEAR, ItemRarity.COMMON, 0, true, false, null, order++);
        seedCharacterItem("hat_beanie", "h1", "Mũ len xanh", "Mũ len xanh đậm có chóp bông.",
                CharacterItemCategory.HEADGEAR, ItemRarity.COMMON, 0, true, false, null, order++);
        seedCharacterItem("hat_headphones", "h2", "Tai nghe xanh", "Tai nghe chụp tai êm dịu cho phiên Pomodoro.",
                CharacterItemCategory.HEADGEAR, ItemRarity.COMMON, 350, false, false, null, order++);
        seedCharacterItem("hat_beret", "h3", "Mũ nồi họa sĩ", "Chiếc mũ nồi nâu ấm phong cách studio.",
                CharacterItemCategory.HEADGEAR, ItemRarity.COMMON, 400, false, false, null, order++);
        seedCharacterItem("hat_cat_ears", "h4", "Băng đô tai mèo", "Đôi tai mèo nhỏ xinh mềm mại.",
                CharacterItemCategory.HEADGEAR, ItemRarity.RARE, 650, false, false, null, order++);
        seedCharacterItem("hat_bear_hood", "h5", "Mũ tai gấu", "Mũ len tai gấu nâu ấm áp.",
                CharacterItemCategory.HEADGEAR, ItemRarity.RARE, 750, false, false, null, order++);
        seedCharacterItem("hat_astro_helmet", "h6", "Mũ kính phi hành gia", "Mũ vòm kính xanh ánh sáng dịu.",
                CharacterItemCategory.HEADGEAR, ItemRarity.LEGENDARY, 1200, false, false, null, order++);
        seedCharacterItem("hat_owl_wizard", "h7", "Mũ phù thủy", "Mũ chóp nhọn thêu sao cho hội học khuya.",
                CharacterItemCategory.HEADGEAR, ItemRarity.LEGENDARY, 1100, false, false, null, order++);

        seedCharacterItem("hat_santa", "h8", "Mũ Noel", "Mũ đỏ có viền trắng và chóp bông.",
                CharacterItemCategory.HEADGEAR, ItemRarity.RARE, 850, false, false, null, order++);

        // Outfits
        seedCharacterItem("outfit_classic", "o0", "Áo xanh Focoya", "Áo xanh dương phối khăn trắng.",
                CharacterItemCategory.OUTFIT, ItemRarity.COMMON, 0, true, false, null, order++);
        seedCharacterItem("outfit_rainy_hoodie", "o1", "Áo có mũ", "Áo xanh xám có mũ trùm đầu.",
                CharacterItemCategory.OUTFIT, ItemRarity.COMMON, 450, false, false, null, order++);
        seedCharacterItem("outfit_cardigan", "o2", "Áo len nâu", "Áo khoác len nâu đậm phối sơ mi trắng.",
                CharacterItemCategory.OUTFIT, ItemRarity.COMMON, 500, false, false, null, order++);
        seedCharacterItem("outfit_barista", "o3", "Tạp dề nâu", "Tạp dề vải nâu cà phê cùng áo màu kem.",
                CharacterItemCategory.OUTFIT, ItemRarity.COMMON, 550, false, false, null, order++);
        seedCharacterItem("outfit_sakura", "o4", "Áo khoác hồng", "Áo khoác haori sắc hồng phớt viền kem.",
                CharacterItemCategory.OUTFIT, ItemRarity.RARE, 850, false, false, null, order++);
        seedCharacterItem("outfit_cat_onesie", "o5", "Bộ đồ mèo", "Trang phục liền thân xám xanh có đuôi nhỏ.",
                CharacterItemCategory.OUTFIT, ItemRarity.RARE, 950, false, false, null, order++);
        seedCharacterItem("outfit_bear_hoodie", "o6", "Bộ đồ gấu", "Bộ đồ màu nâu mật ong.",
                CharacterItemCategory.OUTFIT, ItemRarity.RARE, 950, false, false, null, order++);
        seedCharacterItem("outfit_astro_suit", "o7", "Bộ đồ vũ trụ", "Bộ đồ thám hiểm trắng bạc với điểm nhấn cam.",
                CharacterItemCategory.OUTFIT, ItemRarity.LEGENDARY, 1500, false, false, null, order++);
        seedCharacterItem("outfit_owl_robe", "o8", "Áo choàng tím", "Áo choàng tím đêm viền vàng thanh lịch.",
                CharacterItemCategory.OUTFIT, ItemRarity.LEGENDARY, 1400, false, false, null, order++);

        seedCharacterItem("outfit_santa", "o9", "Áo khoác Noel", "Áo khoác đỏ viền trắng, thắt lưng khóa vàng.",
                CharacterItemCategory.OUTFIT, ItemRarity.LEGENDARY, 1400, false, false, null, order++);

        // Accessories
        seedCharacterItem("acc_none", "a0", "Không phụ kiện", "Giữ diện mạo tối giản, gọn gàng.",
                CharacterItemCategory.ACCESSORY, ItemRarity.COMMON, 0, true, false, null, order++);
        seedCharacterItem("acc_glasses", "a1", "Kính tròn", "Kính tròn gọng vàng.",
                CharacterItemCategory.ACCESSORY, ItemRarity.COMMON, 250, false, false, null, order++);
        seedCharacterItem("acc_scarf", "a2", "Khăn len đỏ", "Khăn quàng cổ màu đỏ ấm áp.",
                CharacterItemCategory.ACCESSORY, ItemRarity.COMMON, 300, false, false, null, order++);
        seedCharacterItem("acc_backpack", "a3", "Ba lô nhỏ", "Ba lô nhỏ gọn đựng vừa cuốn sổ tay.",
                CharacterItemCategory.ACCESSORY, ItemRarity.COMMON, 400, false, false, null, order++);
        seedCharacterItem("acc_coffee", "a4", "Ly cà phê", "Tách cà phê nóng cho giờ giải lao thư giãn.",
                CharacterItemCategory.ACCESSORY, ItemRarity.RARE, 500, false, false, null, order++);
        seedCharacterItem("acc_wings", "a5", "Cánh sao nhỏ", "Đôi cánh pha lê lấp lánh sau lưng.",
                CharacterItemCategory.ACCESSORY, ItemRarity.LEGENDARY, 1100, false, false, null, order++);
        seedCharacterItem("acc_book", "a6", "Sách bìa xanh", "Cuốn sổ bìa da xanh đặt gọn bên tay.",
                CharacterItemCategory.ACCESSORY, ItemRarity.COMMON, 350, false, false, null, order++);

        seedCharacterItem("acc_santa_beard", "a7", "Râu trắng", "Bộ râu trắng bồng bềnh của Ông Già Noel.",
                CharacterItemCategory.ACCESSORY, ItemRarity.RARE, 650, false, false, null, order++);

        // Auras
        seedCharacterItem("aura_none", "u0", "Ánh đèn dịu", "Ánh sáng sân khấu tự nhiên.",
                CharacterItemCategory.AURA, ItemRarity.COMMON, 0, true, false, null, order++);
        seedCharacterItem("aura_focus", "u1", "Vòng sáng xanh", "Vòng sáng màu xanh bạc hà dưới chân.",
                CharacterItemCategory.AURA, ItemRarity.COMMON, 350, false, false, null, order++);
        seedCharacterItem("aura_sakura", "u2", "Cánh hoa anh đào", "Những cánh hoa hồng trôi nhẹ quanh nhân vật.",
                CharacterItemCategory.AURA, ItemRarity.RARE, 650, false, false, null, order++);
        seedCharacterItem("aura_fireflies", "u3", "Đom đóm đêm", "Đốm sáng vàng ấm bồng bềnh yên bình.",
                CharacterItemCategory.AURA, ItemRarity.RARE, 750, false, false, null, order++);
        seedCharacterItem("aura_golden", "u4", "Vòng sáng vàng", "Vòng vàng dưới chân và những đốm sáng lấp lánh.",
                CharacterItemCategory.AURA, ItemRarity.LEGENDARY, 1300, false, false, null, order++);

        // Avatar Frames
        seedCharacterItem("frame_none", "f0", "Không khung", "Viền trơn gọn gàng, tối giản.",
                CharacterItemCategory.AVATAR_FRAME, ItemRarity.COMMON, 0, true, false, null, order++);
        seedCharacterItem("frame_focoya_blue", "f1", "Viền xanh Focoya", "Vòng gradient xanh dương đặc trưng của Focoya.",
                CharacterItemCategory.AVATAR_FRAME, ItemRarity.COMMON, 250, false, false, null, order++);
        seedCharacterItem("frame_warm_latte", "f2", "Cà phê ấm", "Viền nâu latte phối kem ấm áp phong cách quán mưa.",
                CharacterItemCategory.AVATAR_FRAME, ItemRarity.COMMON, 300, false, false, null, order++);
        seedCharacterItem("frame_sakura", "f3", "Cánh hoa anh đào", "Viền hồng phấn thanh thoát với ánh sáng dịu nhẹ.",
                CharacterItemCategory.AVATAR_FRAME, ItemRarity.RARE, 550, false, false, null, order++);
        seedCharacterItem("frame_autumn", "f4", "Rừng thu lá đỏ", "Sắc hổ phách và cam đồng ấm rực mùa thu.",
                CharacterItemCategory.AVATAR_FRAME, ItemRarity.RARE, 600, false, false, null, order++);
        seedCharacterItem("frame_starlight", "f5", "Đêm sao tĩnh lặng", "Viền chàm tím ánh xanh dịu cho những buổi học khuya.",
                CharacterItemCategory.AVATAR_FRAME, ItemRarity.RARE, 750, false, false, null, order++);
        seedCharacterItem("frame_golden_halo", "f6", "Vầng hào quang vàng", "Viền vàng kim xoay nhẹ đầy nổi bật.",
                CharacterItemCategory.AVATAR_FRAME, ItemRarity.LEGENDARY, 1200, false, false, null, order++);
        seedCharacterItem("frame_aurora", "f7", "Tinh vân cực quang", "Dải chuyển sắc lam – tím – bạc hà chuyển động êm dịu.",
                CharacterItemCategory.AVATAR_FRAME, ItemRarity.LEGENDARY, 1500, false, false, null, order++);
    }

    private void seedCharacterItem(String code,
                                   String shortCode,
                                   String name,
                                   String description,
                                   CharacterItemCategory category,
                                   ItemRarity rarity,
                                   int priceCoins,
                                   boolean isDefault,
                                   boolean isFeatured,
                                   String bundleConfig,
                                   int sortOrder) {
        var existing = characterItemRepository.findByCode(code);
        if (existing.isPresent()) {
            var saved = existing.get();
            if (!name.equals(saved.getName()) || !description.equals(saved.getDescription())
                    || saved.getSortOrder() != sortOrder) {
                saved.setName(name);
                saved.setDescription(description);
                saved.setSortOrder(sortOrder);
                characterItemRepository.save(saved);
            }
            return;
        }
        CharacterItemEntity item = new CharacterItemEntity();
        item.setCode(code);
        item.setShortCode(shortCode);
        item.setName(name);
        item.setDescription(description);
        item.setCategory(category);
        item.setRarity(rarity);
        item.setPriceCoins(priceCoins);
        item.setDefault(isDefault);
        item.setFeatured(isFeatured);
        item.setBundleConfig(bundleConfig);
        item.setSortOrder(sortOrder);
        characterItemRepository.save(item);
    }

    private void seedPublicRoom(String name, String theme, int maxSlots, String image, String description) {
        var existing = roomRepository.findByNameAndVisibility(name, RoomVisibility.PUBLIC);
        if (existing.isPresent()) {
            RoomEntity room = existing.get();
            if (room.getSceneKey() != null && LEGACY_SCENE_KEYS.contains(room.getSceneKey()) && !image.equals(room.getSceneKey())) {
                room.setSceneKey(image);
                roomRepository.save(room);
            }
            return;
        }

        // Phòng public: không có chủ (owner = null), không có mã mời -> khớp CHECK chk_rooms_private_fields.
        RoomEntity room = new RoomEntity();
        room.setName(name);
        room.setThemeKey(theme);
        room.setSceneKey(image);
        room.setDescription(description);
        room.setMaxSlots(maxSlots);
        room.setVisibility(RoomVisibility.PUBLIC);
        roomRepository.save(room);
    }

    private void seedBadge(String code,
                           String name,
                           String description,
                           String iconKey,
                           String conditionType,
                           int conditionValue) {
        if (badgeRepository.existsByCode(code)) {
            return;
        }

        BadgeEntity badge = new BadgeEntity();
        badge.setCode(code);
        badge.setName(name);
        badge.setDescription(description);
        badge.setIconKey(iconKey);
        badge.setConditionType(conditionType);
        badge.setConditionValue(conditionValue);
        badgeRepository.save(badge);
    }
}
