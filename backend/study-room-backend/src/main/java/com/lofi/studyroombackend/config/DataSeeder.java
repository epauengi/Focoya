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

    @Autowired
    public DataSeeder(RoomRepository roomRepository,
                      BadgeRepository badgeRepository,
                      CharacterItemRepository characterItemRepository) {
        this.roomRepository = roomRepository;
        this.badgeRepository = badgeRepository;
        this.characterItemRepository = characterItemRepository;
    }

    public DataSeeder(RoomRepository roomRepository, BadgeRepository badgeRepository) {
        this(roomRepository, badgeRepository, null);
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
            seedCharacterCatalog();
        }
    }

    private void seedCharacterCatalog() {
        int order = 1;
        // 6 Featured Full Skins
        seedCharacterItem("skin_librarian", "s1", "Thủ thư nửa đêm",
                "Bộ trang phục cardigan ấm, kính tròn tri thức và tông kem dịu mắt.",
                CharacterItemCategory.SKIN, ItemRarity.COMMON, 1200, false, true, "p1:h0:o2:a1:u0", order++);
        seedCharacterItem("skin_barista", "s2", "Barista chiều mưa",
                "Mũ nồi họa sĩ, tạp dề quán quen và ly latte nóng cho buổi tập trung dài.",
                CharacterItemCategory.SKIN, ItemRarity.COMMON, 1600, false, true, "p0:h3:o3:a4:u0", order++);
        seedCharacterItem("skin_sakura", "s3", "Học giả Anh đào",
                "Áo haori anh đào bay nhẹ cùng sách cổ điển và làn cánh hoa mềm mại.",
                CharacterItemCategory.SKIN, ItemRarity.RARE, 2000, false, true, "p3:h0:o4:a6:u2", order++);
        seedCharacterItem("skin_cat", "s4", "Mèo Lofi",
                "Tai mèo tinh nghịch, bộ onesie êm ái và hào quang tập trung xanh dịu.",
                CharacterItemCategory.SKIN, ItemRarity.RARE, 2400, false, true, "p0:h4:o5:a2:u1", order++);
        seedCharacterItem("skin_bear", "s5", "Gấu Trầm Tĩnh",
                "Mũ tai gấu ấm áp, balo du hành và đom đóm nhẹ nhàng quanh bước chân.",
                CharacterItemCategory.SKIN, ItemRarity.RARE, 2800, false, true, "p1:h5:o6:a3:u3", order++);
        seedCharacterItem("skin_astro", "s6", "Phi hành gia Trạm Đêm",
                "Mũ kính ánh sao, bộ giáp trạm đêm và vòng nguyệt quế vàng huyền thoại.",
                CharacterItemCategory.SKIN, ItemRarity.LEGENDARY, 3600, false, true, "p4:h6:o7:a5:u4", order++);

        // Body Tones
        seedCharacterItem("tone_porcelain", "p0", "Sứ trắng", "Tông nền sứ trắng đặc trưng của Focoya.",
                CharacterItemCategory.BODY_TONE, ItemRarity.COMMON, 0, true, false, null, order++);
        seedCharacterItem("tone_cream", "p1", "Kem ấm", "Sắc kem vani nhẹ nhàng, hợp ánh đèn bàn học.",
                CharacterItemCategory.BODY_TONE, ItemRarity.COMMON, 150, false, false, null, order++);
        seedCharacterItem("tone_sky", "p2", "Pastel xanh", "Tông xanh mây dịu mắt cho những giờ đọc sâu.",
                CharacterItemCategory.BODY_TONE, ItemRarity.COMMON, 200, false, false, null, order++);
        seedCharacterItem("tone_mochi", "p3", "Mochi hồng", "Tông phấn hoa anh đào ngọt ngào.",
                CharacterItemCategory.BODY_TONE, ItemRarity.RARE, 350, false, false, null, order++);
        seedCharacterItem("tone_starlight", "p4", "Ánh sao đêm", "Sắc lam tím ánh trăng tĩnh lặng.",
                CharacterItemCategory.BODY_TONE, ItemRarity.RARE, 450, false, false, null, order++);

        // Headgear
        seedCharacterItem("hat_hair", "h0", "Tóc mái gọn", "Kiểu tóc mái tối giản gọn gàng.",
                CharacterItemCategory.HEADGEAR, ItemRarity.COMMON, 0, true, false, null, order++);
        seedCharacterItem("hat_beanie", "h1", "Mũ len Beanie", "Mũ len xanh midnight mặc định khi vào phòng.",
                CharacterItemCategory.HEADGEAR, ItemRarity.COMMON, 0, true, false, null, order++);
        seedCharacterItem("hat_headphones", "h2", "Tai nghe Lofi", "Tai nghe chụp tai êm dịu cho phiên Pomodoro.",
                CharacterItemCategory.HEADGEAR, ItemRarity.COMMON, 350, false, false, null, order++);
        seedCharacterItem("hat_beret", "h3", "Mũ nồi họa sĩ", "Chiếc mũ nồi nâu ấm phong cách studio.",
                CharacterItemCategory.HEADGEAR, ItemRarity.COMMON, 400, false, false, null, order++);
        seedCharacterItem("hat_cat_ears", "h4", "Băng đô tai mèo", "Đôi tai mèo nhỏ xinh mềm mại.",
                CharacterItemCategory.HEADGEAR, ItemRarity.RARE, 650, false, false, null, order++);
        seedCharacterItem("hat_bear_hood", "h5", "Mũ tai gấu", "Mũ len tai gấu nâu ấm áp.",
                CharacterItemCategory.HEADGEAR, ItemRarity.RARE, 750, false, false, null, order++);
        seedCharacterItem("hat_astro_helmet", "h6", "Mũ kính phi hành gia", "Mũ vòm kính xanh ánh sáng dịu.",
                CharacterItemCategory.HEADGEAR, ItemRarity.LEGENDARY, 1200, false, false, null, order++);
        seedCharacterItem("hat_owl_wizard", "h7", "Mũ phù thủy cú đêm", "Mũ chóp nhọn thêu sao cho hội học khuya.",
                CharacterItemCategory.HEADGEAR, ItemRarity.LEGENDARY, 1100, false, false, null, order++);

        // Outfits
        seedCharacterItem("outfit_classic", "o0", "Sweater Focoya", "Áo len xanh Focoya cổ điển thoải mái.",
                CharacterItemCategory.OUTFIT, ItemRarity.COMMON, 0, true, false, null, order++);
        seedCharacterItem("outfit_rainy_hoodie", "o1", "Hoodie Đêm Mưa", "Hoodie xanh xám giữ ấm bên khung cửa mưa.",
                CharacterItemCategory.OUTFIT, ItemRarity.COMMON, 450, false, false, null, order++);
        seedCharacterItem("outfit_cardigan", "o2", "Cardigan Thư Viện", "Áo khoác len nâu đậm phối sơ mi trắng.",
                CharacterItemCategory.OUTFIT, ItemRarity.COMMON, 500, false, false, null, order++);
        seedCharacterItem("outfit_barista", "o3", "Tạp dề Barista", "Tạp dề vải nâu cà phê cùng áo phông kem.",
                CharacterItemCategory.OUTFIT, ItemRarity.COMMON, 550, false, false, null, order++);
        seedCharacterItem("outfit_sakura", "o4", "Haori Anh Đào", "Áo khoác haori sắc hồng phớt viền kem.",
                CharacterItemCategory.OUTFIT, ItemRarity.RARE, 850, false, false, null, order++);
        seedCharacterItem("outfit_cat_onesie", "o5", "Bộ Mèo Onesie", "Trang phục liền thân xám xanh có đuôi nhỏ.",
                CharacterItemCategory.OUTFIT, ItemRarity.RARE, 950, false, false, null, order++);
        seedCharacterItem("outfit_bear_hoodie", "o6", "Hoodie Gấu Nâu", "Hoodie bông mịn nâu mật ong ấm áp.",
                CharacterItemCategory.OUTFIT, ItemRarity.RARE, 950, false, false, null, order++);
        seedCharacterItem("outfit_astro_suit", "o7", "Giáp Phi Hành Gia", "Bộ đồ thám hiểm trắng bạc với điểm nhấn cam.",
                CharacterItemCategory.OUTFIT, ItemRarity.LEGENDARY, 1500, false, false, null, order++);
        seedCharacterItem("outfit_owl_robe", "o8", "Áo Choàng Cú Đêm", "Áo choàng tím đêm viền vàng thanh lịch.",
                CharacterItemCategory.OUTFIT, ItemRarity.LEGENDARY, 1400, false, false, null, order++);

        // Accessories
        seedCharacterItem("acc_none", "a0", "Không phụ kiện", "Giữ diện mạo tối giản, gọn gàng.",
                CharacterItemCategory.ACCESSORY, ItemRarity.COMMON, 0, true, false, null, order++);
        seedCharacterItem("acc_glasses", "a1", "Kính tròn tri thức", "Gọng kính mảnh vàng kim tinh tế.",
                CharacterItemCategory.ACCESSORY, ItemRarity.COMMON, 250, false, false, null, order++);
        seedCharacterItem("acc_scarf", "a2", "Khăn choàng len", "Khăn choàng cổ ấm áp màu xanh biển đậm.",
                CharacterItemCategory.ACCESSORY, ItemRarity.COMMON, 300, false, false, null, order++);
        seedCharacterItem("acc_backpack", "a3", "Balo du hành", "Balo nhỏ gọn luôn mang theo sổ tay học tập.",
                CharacterItemCategory.ACCESSORY, ItemRarity.COMMON, 400, false, false, null, order++);
        seedCharacterItem("acc_coffee", "a4", "Cốc latte ấm", "Tách cà phê nóng cho giờ giải lao thư giãn.",
                CharacterItemCategory.ACCESSORY, ItemRarity.RARE, 500, false, false, null, order++);
        seedCharacterItem("acc_wings", "a5", "Cánh sao nhỏ", "Đôi cánh pha lê lấp lánh sau lưng.",
                CharacterItemCategory.ACCESSORY, ItemRarity.LEGENDARY, 1100, false, false, null, order++);
        seedCharacterItem("acc_book", "a6", "Sách cổ điển", "Cuốn sổ bìa da xanh đặt gọn bên tay.",
                CharacterItemCategory.ACCESSORY, ItemRarity.COMMON, 350, false, false, null, order++);

        // Auras
        seedCharacterItem("aura_none", "u0", "Ánh đèn dịu", "Ánh sáng sân khấu tự nhiên.",
                CharacterItemCategory.AURA, ItemRarity.COMMON, 0, true, false, null, order++);
        seedCharacterItem("aura_focus", "u1", "Vòng tập trung xanh", "Vòng sáng xanh mint xoay nhẹ dưới chân.",
                CharacterItemCategory.AURA, ItemRarity.COMMON, 350, false, false, null, order++);
        seedCharacterItem("aura_sakura", "u2", "Cánh hoa anh đào", "Những cánh hoa hồng trôi nhẹ quanh nhân vật.",
                CharacterItemCategory.AURA, ItemRarity.RARE, 650, false, false, null, order++);
        seedCharacterItem("aura_fireflies", "u3", "Đom đóm đêm", "Đốm sáng vàng ấm bồng bềnh yên bình.",
                CharacterItemCategory.AURA, ItemRarity.RARE, 750, false, false, null, order++);
        seedCharacterItem("aura_golden", "u4", "Vòng nguyệt quế vàng", "Hào quang vàng ấm tôn vinh kỷ luật học tập.",
                CharacterItemCategory.AURA, ItemRarity.LEGENDARY, 1300, false, false, null, order++);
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
        if (characterItemRepository.existsByCode(code)) {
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
