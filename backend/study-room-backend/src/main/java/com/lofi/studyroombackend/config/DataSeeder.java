package com.lofi.studyroombackend.config;

import com.lofi.studyroombackend.entity.BadgeEntity;
import com.lofi.studyroombackend.entity.RoomEntity;
import com.lofi.studyroombackend.entity.enums.RoomVisibility;
import com.lofi.studyroombackend.repository.BadgeRepository;
import com.lofi.studyroombackend.repository.RoomRepository;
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

    public DataSeeder(RoomRepository roomRepository, BadgeRepository badgeRepository) {
        this.roomRepository = roomRepository;
        this.badgeRepository = badgeRepository;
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
