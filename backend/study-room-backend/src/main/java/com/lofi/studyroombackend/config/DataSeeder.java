package com.lofi.studyroombackend.config;

import com.lofi.studyroombackend.entity.BadgeEntity;
import com.lofi.studyroombackend.entity.CharacterItemEntity;
import com.lofi.studyroombackend.entity.GamificationProfileEntity;
import com.lofi.studyroombackend.entity.RoomEntity;
import com.lofi.studyroombackend.entity.UserEntity;
import com.lofi.studyroombackend.entity.WishEntity;
import com.lofi.studyroombackend.entity.enums.CharacterItemCategory;
import com.lofi.studyroombackend.entity.enums.ItemRarity;
import com.lofi.studyroombackend.entity.enums.RoomVisibility;
import com.lofi.studyroombackend.entity.enums.UserRole;
import com.lofi.studyroombackend.entity.enums.UserStatus;
import com.lofi.studyroombackend.entity.enums.WishCategory;
import com.lofi.studyroombackend.media.MediaPresetCatalog;
import com.lofi.studyroombackend.media.MediaPresetEntity;
import com.lofi.studyroombackend.media.MediaPresetRepository;
import com.lofi.studyroombackend.media.dto.MediaItemResponse;
import com.lofi.studyroombackend.repository.BadgeRepository;
import com.lofi.studyroombackend.repository.CharacterItemRepository;
import com.lofi.studyroombackend.repository.GamificationProfileRepository;
import com.lofi.studyroombackend.repository.RoomRepository;
import com.lofi.studyroombackend.repository.UserRepository;
import com.lofi.studyroombackend.repository.WishRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.CommandLineRunner;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;

import java.util.Locale;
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

    @Autowired(required = false)
    private WishRepository wishRepository;

    @Autowired(required = false)
    private UserRepository userRepository;

    @Autowired(required = false)
    private GamificationProfileRepository gamificationProfileRepository;

    @Autowired(required = false)
    private PasswordEncoder passwordEncoder;

    @Autowired(required = false)
    private MediaPresetRepository mediaPresetRepository;

    @Autowired(required = false)
    private MediaPresetCatalog mediaPresetCatalog;

    @Value("${admin.bootstrap.email:}")
    private String adminBootstrapEmail = "";

    @Value("${admin.bootstrap.password:}")
    private String adminBootstrapPassword = "";

    @Value("${admin.bootstrap.display-name:Focoya Admin}")
    private String adminBootstrapDisplayName = "Focoya Admin";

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
        if (wishRepository != null) {
            seedSampleWishes();
        }
        if (mediaPresetRepository != null && mediaPresetCatalog != null) {
            seedMediaPresets();
        }
        bootstrapAdmin();
    }

    private void seedMediaPresets() {
        if (mediaPresetRepository.count() > 0) {
            return;
        }
        int order = 1;
        for (MediaItemResponse item : mediaPresetCatalog.getPresets()) {
            if (mediaPresetRepository.existsByExternalKey(item.id())) {
                continue;
            }
            MediaPresetEntity entity = new MediaPresetEntity();
            entity.setExternalKey(item.id());
            entity.setProvider(item.provider());
            entity.setMediaType(item.mediaType());
            entity.setExternalId(item.externalId());
            entity.setCanonicalUrl(item.canonicalUrl());
            entity.setEmbedUrl(item.embedUrl());
            entity.setTitle(item.title());
            entity.setAuthorName(item.authorName());
            entity.setThumbnailUrl(item.thumbnailUrl());
            entity.setCategory(item.category());
            entity.setActive(true);
            entity.setSortOrder(order++);
            mediaPresetRepository.save(entity);
        }
    }

    private void bootstrapAdmin() {
        if (userRepository == null || adminBootstrapEmail == null || adminBootstrapEmail.isBlank()) {
            return;
        }
        String email = adminBootstrapEmail.trim().toLowerCase(Locale.ROOT);
        var existing = userRepository.findByEmail(email);
        if (existing.isPresent()) {
            UserEntity user = existing.get();
            boolean changed = false;
            if (user.getRole() != UserRole.ADMIN) {
                user.setRole(UserRole.ADMIN);
                changed = true;
            }
            if (user.getStatus() != UserStatus.ACTIVE) {
                user.setStatus(UserStatus.ACTIVE);
                user.setSuspendedUntil(null);
                user.setSuspensionReason(null);
                changed = true;
            }
            if (changed) {
                user.setTokenVersion(user.getTokenVersion() + 1);
                userRepository.save(user);
            }
            return;
        }
        if (passwordEncoder == null || adminBootstrapPassword == null || adminBootstrapPassword.isBlank()) {
            return;
        }
        UserEntity admin = new UserEntity();
        admin.setEmail(email);
        admin.setPasswordHash(passwordEncoder.encode(adminBootstrapPassword));
        String displayName = (adminBootstrapDisplayName == null || adminBootstrapDisplayName.isBlank())
                ? "Focoya Admin"
                : adminBootstrapDisplayName.trim();
        admin.setDisplayName(displayName.length() > 50 ? displayName.substring(0, 50) : displayName);
        admin.setRole(UserRole.ADMIN);
        admin.setStatus(UserStatus.ACTIVE);
        admin = userRepository.save(admin);

        if (gamificationProfileRepository != null) {
            GamificationProfileEntity gp = new GamificationProfileEntity();
            gp.setUser(admin);
            gp.setFocusCoins(20_000);
            gamificationProfileRepository.save(gp);
        }
    }

    private void seedSampleWishes() {
        seedWish("Học kỳ này qua hết các môn và bảo vệ đồ án SE347 thật trọn vẹn!", WishCategory.EXAM, "sakura", "crimson", false, 12);
        seedWish("Chinh phục mục tiêu GPA 3.6+ và không bỏ lỡ deadline nào.", WishCategory.GRADE, "sky", "cobalt", false, 9);
        seedWish("Duy trì thói quen học ít nhất 2 phiên Pomodoro mỗi tối suốt 30 ngày.", WishCategory.HABIT, "amber", "sepia", false, 7);
        seedWish("Ngủ đủ giấc, giữ tâm bình an trước kỳ thi cuối kỳ.", WishCategory.WELLBEING, "sage", "forest", true, 15);
        seedWish("Đạt IELTS 7.0 trước mùa hè năm sau!", WishCategory.GRADE, "cream", "ink", false, 11);
        seedWish("Chúc mọi người đang ngồi học trong Focoya hôm nay đều đạt điểm A+!", WishCategory.OTHER, "amber", "crimson", false, 18);
        seedWish("Bớt trì hoãn, mỗi ngày tiến bộ hơn hôm qua 1% là đủ.", WishCategory.HABIT, "cream", "sepia", true, 6);

        // Điều ước mẫu bị loại vì nhảm nhí / không hợp lệ để minh họa bộ lọc kiểm duyệt.
        seedRejectedWish("asdfghjkl 123456789", WishCategory.OTHER, "Nội dung gõ bừa bàn phím, không có ý nghĩa.");
        seedRejectedWish("aaaaaaaaaaaaaa", WishCategory.EXAM, "Chứa chuỗi ký tự lặp vô nghĩa (spam ký tự).");
        seedRejectedWish("test", WishCategory.OTHER, "Nội dung quá ngắn hoặc chỉ mang tính thử nghiệm, chưa thành một điều ước rõ ràng.");
    }

    private void seedRejectedWish(String content, WishCategory category, String reason) {
        if (wishRepository.existsByContentAndUserIsNull(content)) {
            return;
        }
        WishEntity wish = new WishEntity();
        wish.setContent(content);
        wish.setCategory(category);
        wish.setPaperColor("cream");
        wish.setInkColor("ink");
        wish.setAnonymous(true);
        wish.setRejected(true);
        wish.setRejectionReason(reason);
        wishRepository.save(wish);
    }

    private void seedWish(String content, WishCategory category, String paperColor, String inkColor, boolean anonymous, int blessings) {
        if (wishRepository.existsByContentAndUserIsNull(content)) {
            return;
        }
        WishEntity wish = new WishEntity();
        wish.setContent(content);
        wish.setCategory(category);
        wish.setPaperColor(paperColor);
        wish.setInkColor(inkColor);
        wish.setAnonymous(anonymous);
        wish.setBlessingCount(blessings);
        wishRepository.save(wish);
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
            jdbcTemplate.execute("ALTER TABLE user_character_items DROP CONSTRAINT IF EXISTS user_character_items_source_check");
            jdbcTemplate.execute(
                    "ALTER TABLE user_character_items ADD CONSTRAINT user_character_items_source_check " +
                    "CHECK (source IN ('DEFAULT','PURCHASE','MYSTERY_BOX','QUEST','BUNDLE','ADMIN_GRANT'))");
        } catch (Exception ignored) {
            // Non-PostgreSQL or restricted DDL environments can skip safely.
        }
    }

    private void seedCharacterCatalog() {
        int order = 1;
        // Preset Characters (fixed standalone 3D characters, zero custom overrides)
        seedCharacterItem("skin_student", "s0", "Học Sinh Focoya",
                "Nhân vật khởi đầu năng động trong áo hoodie ấm áp.",
                CharacterItemCategory.SKIN, ItemRarity.COMMON, 0, true, false, null, order++);
        seedCharacterItem("skin_doraemon", "s8", "Doraemon",
                "Chú mèo máy xanh dễ thương đến từ tương lai.",
                CharacterItemCategory.SKIN, ItemRarity.LEGENDARY, 2400, false, true, null, order++);
        seedCharacterItem("skin_chiikawa", "s9", "Chiikawa Usagi",
                "Bé thỏ Usagi siêu năng lượng, đáng yêu hết nấc.",
                CharacterItemCategory.SKIN, ItemRarity.LEGENDARY, 2200, false, true, null, order++);
        seedCharacterItem("skin_santa", "s7", "Ông Già Noel",
                "Ông già Noel phúc hậu với bộ đồ đỏ và râu trắng đặc trưng.",
                CharacterItemCategory.SKIN, ItemRarity.LEGENDARY, 2000, false, true, null, order++);
        seedCharacterItem("skin_shizuka", "s10", "Shizuka",
                "Cô bạn Shizuka hiền dịu, chăm chỉ trong nhóm bạn Doraemon.",
                CharacterItemCategory.SKIN, ItemRarity.RARE, 1600, false, true, null, order++);
        seedCharacterItem("skin_sakura", "s3", "Chibi Maid Lam",
                "Nhân vật chibi anime xanh lam đáng yêu.",
                CharacterItemCategory.SKIN, ItemRarity.LEGENDARY, 1800, false, true, null, order++);
        seedCharacterItem("skin_witch", "s11", "Phù Thủy Nhí",
                "Cô bé phù thủy tinh nghịch với chiếc mũ chóp huyền bí.",
                CharacterItemCategory.SKIN, ItemRarity.RARE, 1500, false, true, null, order++);
        seedCharacterItem("skin_cat", "s4", "Mèo Đêm",
                "Bé mèo đen bí ẩn và dễ thương cho những đêm học muộn.",
                CharacterItemCategory.SKIN, ItemRarity.RARE, 1400, false, true, null, order++);
        seedCharacterItem("skin_astro", "s6", "Phi Hành Gia",
                "Nhà thám hiểm không gian với bộ đồ du hành vũ trụ.",
                CharacterItemCategory.SKIN, ItemRarity.LEGENDARY, 1900, false, true, null, order++);
        seedCharacterItem("skin_librarian", "s1", "Bạn Mọt Sách",
                "Nobita chăm chỉ với cặp kính tròn quen thuộc.",
                CharacterItemCategory.SKIN, ItemRarity.COMMON, 1100, false, true, null, order++);
        seedCharacterItem("skin_barista", "s2", "Barista Cà Phê",
                "Nhân viên quán cà phê ấm áp, tiếp năng lượng mỗi phiên học.",
                CharacterItemCategory.SKIN, ItemRarity.COMMON, 1000, false, true, null, order++);
        seedCharacterItem("skin_bear", "s5", "Yêu Tinh Rừng Xanh",
                "Cư dân khu rừng nấm nhỏ nhắn và thân thiện.",
                CharacterItemCategory.SKIN, ItemRarity.RARE, 1300, false, true, null, order++);
        seedCharacterItem("skin_gian", "s12", "Chaien",
                "Cậu bạn Chaien hào sảng, năng động với áo vàng sọc tím quen thuộc.",
                CharacterItemCategory.SKIN, ItemRarity.RARE, 1400, false, true, null, order++);
        seedCharacterItem("skin_suneo", "s13", "Xêkô",
                "Xêkô lanh lợi với kiểu tóc nhọn đặc trưng trong nhóm bạn Doraemon.",
                CharacterItemCategory.SKIN, ItemRarity.RARE, 1400, false, true, null, order++);
        seedCharacterItem("skin_dekisugi", "s14", "Dekisugi",
                "Học bá Dekisugi chăm chỉ, người bạn đồng hành lý tưởng khi ôn thi.",
                CharacterItemCategory.SKIN, ItemRarity.RARE, 1600, false, true, null, order++);
        seedCharacterItem("skin_pikachu", "s15", "Pikachu",
                "Bạn đồng hành điện vàng siêu đáng yêu tiếp thêm năng lượng học tập.",
                CharacterItemCategory.SKIN, ItemRarity.LEGENDARY, 2500, false, true, null, order++);
        seedCharacterItem("skin_kirby", "s16", "Kirby",
                "Bé Kirby hồng tròn xoe cùng cây đũa sao phép thuật.",
                CharacterItemCategory.SKIN, ItemRarity.LEGENDARY, 2300, false, true, null, order++);
        seedCharacterItem("skin_mario", "s17", "Mario",
                "Anh chàng Mario mũ đỏ kinh điển sẵn sàng chinh phục mọi mục tiêu.",
                CharacterItemCategory.SKIN, ItemRarity.LEGENDARY, 2400, false, true, null, order++);
        seedCharacterItem("skin_toad", "s18", "Toad",
                "Chú nấm Toad vui vẻ cổ vũ bạn hoàn thành từng phiên Pomodoro.",
                CharacterItemCategory.SKIN, ItemRarity.RARE, 1500, false, true, null, order++);
        seedCharacterItem("skin_jigglypuff", "s19", "Jigglypuff",
                "Bé tròn màu hồng dịu êm mang lại không khí học tập nhẹ nhàng.",
                CharacterItemCategory.SKIN, ItemRarity.RARE, 1600, false, true, null, order++);
        seedCharacterItem("skin_gengar", "s20", "Gengar",
                "Cậu ma tím tinh nghịch dành cho hội cú đêm ôn bài.",
                CharacterItemCategory.SKIN, ItemRarity.LEGENDARY, 2100, false, true, null, order++);
        seedCharacterItem("skin_psyduck", "s21", "Psyduck",
                "Chú vịt ngơ ngác siêu hài hước đồng cảm mọi deadline.",
                CharacterItemCategory.SKIN, ItemRarity.RARE, 1500, false, true, null, order++);
        seedCharacterItem("skin_squirtle", "s22", "Squirtle",
                "Chú rùa xanh năng động giữ tinh thần mát mẻ suốt buổi học.",
                CharacterItemCategory.SKIN, ItemRarity.RARE, 1500, false, true, null, order++);
        seedCharacterItem("skin_snorlax", "s23", "Snorlax",
                "Gấu ngủ tròn mũm mĩm nhắc bạn nghỉ giải lao đúng giờ.",
                CharacterItemCategory.SKIN, ItemRarity.LEGENDARY, 2000, false, true, null, order++);

        // Body Tones (Custom Avatar only)
        seedCharacterItem("tone_porcelain", "p0", "Trắng sứ", "Tông da sáng tự nhiên.",
                CharacterItemCategory.BODY_TONE, ItemRarity.COMMON, 0, true, false, null, order++);
        seedCharacterItem("tone_cream", "p1", "Kem ấm", "Sắc da ấm nhẹ nhàng dưới ánh đèn bàn học.",
                CharacterItemCategory.BODY_TONE, ItemRarity.COMMON, 150, false, false, null, order++);
        seedCharacterItem("tone_sky", "p2", "Mật ong", "Tông da rám nắng khỏe khoắn.",
                CharacterItemCategory.BODY_TONE, ItemRarity.COMMON, 200, false, false, null, order++);
        seedCharacterItem("tone_mochi", "p3", "Hồng phấn", "Tông da sáng ánh hồng tươi tắn.",
                CharacterItemCategory.BODY_TONE, ItemRarity.RARE, 350, false, false, null, order++);
        seedCharacterItem("tone_starlight", "p4", "Nâu ấm", "Tông da nâu mịn ấm áp.",
                CharacterItemCategory.BODY_TONE, ItemRarity.RARE, 450, false, false, null, order++);

        // Headgear & Hair (Custom Avatar only)
        seedCharacterItem("hat_hair", "h0", "Tóc tự nhiên", "Kiểu tóc mềm mại theo mẫu Nam / Nữ.",
                CharacterItemCategory.HEADGEAR, ItemRarity.COMMON, 0, true, false, null, order++);
        seedCharacterItem("hat_beanie", "h1", "Mũ len xanh", "Mũ len dệt kim ấm áp đội trên tóc.",
                CharacterItemCategory.HEADGEAR, ItemRarity.COMMON, 0, true, false, null, order++);
        seedCharacterItem("hat_headphones", "h2", "Tai nghe studio", "Tai nghe chụp tai êm dịu cho phiên Pomodoro.",
                CharacterItemCategory.HEADGEAR, ItemRarity.COMMON, 350, false, false, null, order++);
        seedCharacterItem("hat_beret", "h3", "Mũ lưỡi trai", "Mũ lưỡi trai trẻ trung năng động.",
                CharacterItemCategory.HEADGEAR, ItemRarity.COMMON, 400, false, false, null, order++);
        seedCharacterItem("hat_cat_ears", "h4", "Tóc xoăn lãng tử", "Kiểu tóc uốn bồng bềnh nổi bật.",
                CharacterItemCategory.HEADGEAR, ItemRarity.RARE, 650, false, false, null, order++);
        seedCharacterItem("hat_bear_hood", "h5", "Mũ cói du lịch", "Chiếc mũ cói nhẹ nhàng phong cách mùa hè.",
                CharacterItemCategory.HEADGEAR, ItemRarity.RARE, 750, false, false, null, order++);
        seedCharacterItem("hat_astro_helmet", "h6", "Vương miện vàng", "Vương miện ánh vàng cho top học tập.",
                CharacterItemCategory.HEADGEAR, ItemRarity.LEGENDARY, 1200, false, false, null, order++);
        seedCharacterItem("hat_owl_wizard", "h7", "Mũ phù thủy", "Mũ chóp nhọn ma thuật cho hội học khuya.",
                CharacterItemCategory.HEADGEAR, ItemRarity.LEGENDARY, 1100, false, false, null, order++);
        seedCharacterItem("hat_santa", "h8", "Tóc dài suôn mượt", "Mái tóc dài bồng bềnh thanh lịch.",
                CharacterItemCategory.HEADGEAR, ItemRarity.RARE, 850, false, false, null, order++);
        seedCharacterItem("hair_bob", "h9", "Tóc Bob ngắn", "Kiểu tóc ngắn cá tính, gọn gàng.",
                CharacterItemCategory.HEADGEAR, ItemRarity.COMMON, 300, false, false, null, order++);
        seedCharacterItem("hair_twin", "h10", "Tóc nhuộm xanh đêm", "Mái tóc cá tính phủ sắc xanh Focoya.",
                CharacterItemCategory.HEADGEAR, ItemRarity.RARE, 550, false, false, null, order++);
        seedCharacterItem("hair_spiky", "h11", "Tóc ánh đào", "Mái tóc nhuộm hồng đào dịu ngọt.",
                CharacterItemCategory.HEADGEAR, ItemRarity.RARE, 550, false, false, null, order++);

        // Outfits (Custom Avatar only)
        seedCharacterItem("outfit_classic", "o0", "Áo Focoya Xanh", "Trang phục thường ngày xanh dương tinh tế.",
                CharacterItemCategory.OUTFIT, ItemRarity.COMMON, 0, true, false, null, order++);
        seedCharacterItem("outfit_rainy_hoodie", "o1", "Set Mùa Mưa", "Áo xanh xám trầm phối quần gọn gàng.",
                CharacterItemCategory.OUTFIT, ItemRarity.COMMON, 450, false, false, null, order++);
        seedCharacterItem("outfit_cardigan", "o2", "Áo len nâu", "Áo khoác len nâu ấm áp phối quần kem.",
                CharacterItemCategory.OUTFIT, ItemRarity.COMMON, 500, false, false, null, order++);
        seedCharacterItem("outfit_barista", "o3", "Đồng phục Barista", "Áo kem phối quần nâu cà phê thanh lịch.",
                CharacterItemCategory.OUTFIT, ItemRarity.COMMON, 550, false, false, null, order++);
        seedCharacterItem("outfit_sakura", "o4", "Set Hoa Đào", "Áo hồng pastel phối quần sáng dịu mắt.",
                CharacterItemCategory.OUTFIT, ItemRarity.RARE, 850, false, false, null, order++);
        seedCharacterItem("outfit_cat_onesie", "o5", "Set Đêm Tĩnh Lặng", "Tông xanh than huyền bí tối giản.",
                CharacterItemCategory.OUTFIT, ItemRarity.RARE, 950, false, false, null, order++);
        seedCharacterItem("outfit_bear_hoodie", "o6", "Set Mật Ong", "Áo nâu mật ong trẻ trung năng động.",
                CharacterItemCategory.OUTFIT, ItemRarity.RARE, 950, false, false, null, order++);
        seedCharacterItem("outfit_astro_suit", "o7", "Set Bạc Ánh Sao", "Trang phục trắng bạc phối điểm nhấn cam.",
                CharacterItemCategory.OUTFIT, ItemRarity.LEGENDARY, 1500, false, false, null, order++);
        seedCharacterItem("outfit_owl_robe", "o8", "Set Tím Huyền Bí", "Áo tím đêm phối chi tiết vàng kim.",
                CharacterItemCategory.OUTFIT, ItemRarity.LEGENDARY, 1400, false, false, null, order++);
        seedCharacterItem("outfit_santa", "o9", "Set Đỏ Lễ Hội", "Trang phục đỏ ấm phối trắng nổi bật.",
                CharacterItemCategory.OUTFIT, ItemRarity.LEGENDARY, 1400, false, false, null, order++);

        // Accessories (Custom Avatar only)
        seedCharacterItem("acc_none", "a0", "Không phụ kiện", "Giữ diện mạo tối giản, gọn gàng.",
                CharacterItemCategory.ACCESSORY, ItemRarity.COMMON, 0, true, false, null, order++);
        seedCharacterItem("acc_glasses", "a1", "Kính tròn vàng", "Gọng kính mảnh thanh lịch.",
                CharacterItemCategory.ACCESSORY, ItemRarity.COMMON, 250, false, false, null, order++);
        seedCharacterItem("acc_scarf", "a2", "Khăn len đỏ", "Khăn quàng cổ ấm áp ngày đông.",
                CharacterItemCategory.ACCESSORY, ItemRarity.COMMON, 300, false, false, null, order++);
        seedCharacterItem("acc_backpack", "a3", "Ba lô học sinh", "Chiếc ba lô nhỏ xinh đeo sau lưng.",
                CharacterItemCategory.ACCESSORY, ItemRarity.COMMON, 400, false, false, null, order++);
        seedCharacterItem("acc_coffee", "a4", "Ly cà phê nóng", "Cốc cà phê thơm cho giờ giải lao.",
                CharacterItemCategory.ACCESSORY, ItemRarity.RARE, 500, false, false, null, order++);
        seedCharacterItem("acc_wings", "a5", "Cánh sao pha lê", "Đôi cánh nhỏ lấp lánh sau lưng.",
                CharacterItemCategory.ACCESSORY, ItemRarity.LEGENDARY, 1100, false, false, null, order++);
        seedCharacterItem("acc_book", "a6", "Sách bìa xanh", "Cuốn sách dày cầm gọn trên tay.",
                CharacterItemCategory.ACCESSORY, ItemRarity.COMMON, 350, false, false, null, order++);
        seedCharacterItem("acc_santa_beard", "a7", "Tai nghe cổ", "Tai nghe sành điệu đeo hờ quanh cổ.",
                CharacterItemCategory.ACCESSORY, ItemRarity.RARE, 650, false, false, null, order++);
        seedCharacterItem("acc_guitar", "a8", "Đàn Guitar gỗ", "Cây đàn mộc mạc cho phút thư giãn.",
                CharacterItemCategory.ACCESSORY, ItemRarity.RARE, 700, false, false, null, order++);
        seedCharacterItem("acc_wand", "a9", "Đũa phép sao", "Đũa phép thuật phát sáng nhẹ nhàng.",
                CharacterItemCategory.ACCESSORY, ItemRarity.LEGENDARY, 950, false, false, null, order++);

        // Auras (Custom Avatar only)
        seedCharacterItem("aura_none", "u0", "Ánh đèn dịu", "Ánh sáng sân khấu tự nhiên.",
                CharacterItemCategory.AURA, ItemRarity.COMMON, 0, true, false, null, order++);
        seedCharacterItem("aura_focus", "u1", "Vòng sáng xanh", "Vòng sáng xanh bạc hà dưới chân.",
                CharacterItemCategory.AURA, ItemRarity.COMMON, 350, false, false, null, order++);
        seedCharacterItem("aura_sakura", "u2", "Cánh hoa anh đào", "Cánh hoa hồng trôi nhẹ quanh nhân vật.",
                CharacterItemCategory.AURA, ItemRarity.RARE, 650, false, false, null, order++);
        seedCharacterItem("aura_fireflies", "u3", "Đom đóm đêm", "Đốm sáng vàng ấm bồng bềnh yên bình.",
                CharacterItemCategory.AURA, ItemRarity.RARE, 750, false, false, null, order++);
        seedCharacterItem("aura_golden", "u4", "Vòng sáng vàng", "Vòng vàng kim và bụi sao lấp lánh.",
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
            // Preserve admin edits (price, rarity, featured, availability, sort order) across restarts.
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
