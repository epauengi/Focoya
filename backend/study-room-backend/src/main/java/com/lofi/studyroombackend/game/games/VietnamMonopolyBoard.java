package com.lofi.studyroombackend.game.games;

import java.util.ArrayList;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * Data-driven 40-tile Vietnam Monopoly board and Chance/Community Chest decks.
 * Rule structure adapted from haskaomni/monopoly-3d (src/game/board.ts & cards.ts).
 */
public final class VietnamMonopolyBoard {
    public static final int BOARD_SIZE = 40;
    public static final int STARTING_CASH = 1500;
    public static final int GO_SALARY = 200;
    public static final int JAIL_TILE = 10;
    public static final int JAIL_FINE = 50;
    public static final int MAX_JAIL_TURNS = 3;
    public static final int HOTEL_LEVEL = 5;

    public enum TileType {
        GO,
        PROPERTY,
        RAILROAD,
        UTILITY,
        CHANCE,
        COMMUNITY_CHEST,
        TAX,
        JAIL,
        FREE_PARKING,
        GO_TO_JAIL
    }

    public enum CardEffect {
        CASH,
        MOVE_TO,
        MOVE_BACK,
        NEAREST_RAILROAD,
        NEAREST_UTILITY,
        GO_TO_JAIL,
        GET_OUT_OF_JAIL,
        REPAIRS,
        COLLECT_FROM_OPPONENT,
        PAY_OPPONENT
    }

    public record TileDef(
            int index,
            String name,
            String subtitle,
            TileType type,
            String group,
            int price,
            int houseCost,
            int[] rents
    ) {
        public int mortgageValue() {
            return price / 2;
        }

        public int unmortgageCost() {
            return (int) Math.ceil(price * 0.55);
        }
    }

    public record CardDef(
            String id,
            String deck,
            String title,
            String description,
            CardEffect effect,
            int amount,
            int targetTile
    ) {}

    private static final int[] NO_RENTS = new int[0];

    private static final List<TileDef> TILES = List.of(
            new TileDef(0, "Xuất Phát", "Nhận 200 Tr khi đi qua", TileType.GO, null, 0, 0, NO_RENTS),
            new TileDef(1, "Cần Thơ", "Chợ Nổi Cái Răng", TileType.PROPERTY, "brown", 60, 50, new int[]{2, 10, 30, 90, 160, 250}),
            new TileDef(2, "Khí Vận", "Rút thẻ Khí Vận", TileType.COMMUNITY_CHEST, null, 0, 0, NO_RENTS),
            new TileDef(3, "Cà Mau", "Đất Mũi", TileType.PROPERTY, "brown", 60, 50, new int[]{4, 20, 60, 180, 320, 450}),
            new TileDef(4, "Thuế Thu Nhập", "Nộp ngân sách 200 Tr", TileType.TAX, null, 200, 0, NO_RENTS),
            new TileDef(5, "Ga Hà Nội", "Đường Sắt Bắc Nam", TileType.RAILROAD, "railroad", 200, 0, new int[]{25, 50, 100, 200}),
            new TileDef(6, "Ninh Bình", "Tràng An", TileType.PROPERTY, "sky", 100, 50, new int[]{6, 30, 90, 270, 400, 550}),
            new TileDef(7, "Cơ Hội", "Rút thẻ Cơ Hội", TileType.CHANCE, null, 0, 0, NO_RENTS),
            new TileDef(8, "Sa Pa", "Đỉnh Fansipan", TileType.PROPERTY, "sky", 100, 50, new int[]{6, 30, 90, 270, 400, 550}),
            new TileDef(9, "Hà Giang", "Mã Pí Lèng", TileType.PROPERTY, "sky", 120, 50, new int[]{8, 40, 100, 300, 450, 600}),
            new TileDef(10, "Trại Tạm Giam", "Thăm nuôi / Tạm giam", TileType.JAIL, null, 0, 0, NO_RENTS),
            new TileDef(11, "Huế", "Đại Nội Kinh Thành", TileType.PROPERTY, "coral", 140, 100, new int[]{10, 50, 150, 450, 625, 750}),
            new TileDef(12, "Điện Lực EVN", "Hạ tầng năng lượng", TileType.UTILITY, "utility", 150, 0, new int[]{4, 10}),
            new TileDef(13, "Quảng Bình", "Hang Sơn Đoòng", TileType.PROPERTY, "coral", 140, 100, new int[]{10, 50, 150, 450, 625, 750}),
            new TileDef(14, "Hội An", "Phố Cổ Đèn Lồng", TileType.PROPERTY, "coral", 160, 100, new int[]{12, 60, 180, 500, 700, 900}),
            new TileDef(15, "Ga Huế", "Đường Sắt Bắc Nam", TileType.RAILROAD, "railroad", 200, 0, new int[]{25, 50, 100, 200}),
            new TileDef(16, "Đà Lạt", "Hồ Xuân Hương", TileType.PROPERTY, "amber", 180, 100, new int[]{14, 70, 200, 550, 750, 950}),
            new TileDef(17, "Khí Vận", "Rút thẻ Khí Vận", TileType.COMMUNITY_CHEST, null, 0, 0, NO_RENTS),
            new TileDef(18, "Buôn Ma Thuột", "Thủ Phủ Cà Phê", TileType.PROPERTY, "amber", 180, 100, new int[]{14, 70, 200, 550, 750, 950}),
            new TileDef(19, "Quy Nhơn", "Eo Gió", TileType.PROPERTY, "amber", 200, 100, new int[]{16, 80, 220, 600, 800, 1000}),
            new TileDef(20, "Trạm Dừng Chân", "Nghỉ ngơi miễn phí", TileType.FREE_PARKING, null, 0, 0, NO_RENTS),
            new TileDef(21, "Nha Trang", "Vịnh Ngọc", TileType.PROPERTY, "vermilion", 220, 150, new int[]{18, 90, 250, 700, 875, 1050}),
            new TileDef(22, "Cơ Hội", "Rút thẻ Cơ Hội", TileType.CHANCE, null, 0, 0, NO_RENTS),
            new TileDef(23, "Vũng Tàu", "Mũi Nghinh Phong", TileType.PROPERTY, "vermilion", 220, 150, new int[]{18, 90, 250, 700, 875, 1050}),
            new TileDef(24, "Phú Quốc", "Đảo Ngọc", TileType.PROPERTY, "vermilion", 240, 150, new int[]{20, 100, 300, 750, 925, 1100}),
            new TileDef(25, "Ga Đà Nẵng", "Đường Sắt Bắc Nam", TileType.RAILROAD, "railroad", 200, 0, new int[]{25, 50, 100, 200}),
            new TileDef(26, "Đà Nẵng", "Cầu Rồng", TileType.PROPERTY, "gold", 260, 150, new int[]{22, 110, 330, 800, 975, 1150}),
            new TileDef(27, "Hải Phòng", "Đảo Cát Bà", TileType.PROPERTY, "gold", 260, 150, new int[]{22, 110, 330, 800, 975, 1150}),
            new TileDef(28, "Cấp Nước Sạch", "Hạ tầng đô thị", TileType.UTILITY, "utility", 150, 0, new int[]{4, 10}),
            new TileDef(29, "Hạ Long", "Vịnh Kỳ Quan", TileType.PROPERTY, "gold", 280, 150, new int[]{24, 120, 360, 850, 1025, 1200}),
            new TileDef(30, "Vào Tù", "Đi thẳng tới ô 10", TileType.GO_TO_JAIL, null, 0, 0, NO_RENTS),
            new TileDef(31, "Phố Cổ Hà Nội", "36 Phố Phường", TileType.PROPERTY, "jade", 300, 200, new int[]{26, 130, 390, 900, 1100, 1275}),
            new TileDef(32, "Hồ Tây", "Chùa Trấn Quốc", TileType.PROPERTY, "jade", 300, 200, new int[]{26, 130, 390, 900, 1100, 1275}),
            new TileDef(33, "Khí Vận", "Rút thẻ Khí Vận", TileType.COMMUNITY_CHEST, null, 0, 0, NO_RENTS),
            new TileDef(34, "Bến Thành", "Quận 1 Sài Gòn", TileType.PROPERTY, "jade", 320, 200, new int[]{28, 150, 450, 1000, 1200, 1400}),
            new TileDef(35, "Ga Sài Gòn", "Đường Sắt Bắc Nam", TileType.RAILROAD, "railroad", 200, 0, new int[]{25, 50, 100, 200}),
            new TileDef(36, "Cơ Hội", "Rút thẻ Cơ Hội", TileType.CHANCE, null, 0, 0, NO_RENTS),
            new TileDef(37, "Hồ Hoàn Kiếm", "Tháp Rùa Hà Nội", TileType.PROPERTY, "indigo", 350, 200, new int[]{35, 175, 500, 1100, 1300, 1500}),
            new TileDef(38, "Thuế Xa Xỉ", "Nộp ngân sách 100 Tr", TileType.TAX, null, 100, 0, NO_RENTS),
            new TileDef(39, "Landmark 81", "TP. Hồ Chí Minh", TileType.PROPERTY, "indigo", 400, 200, new int[]{50, 200, 600, 1400, 1700, 2000})
    );

    private static final Map<String, List<Integer>> GROUP_TILES;

    static {
        Map<String, List<Integer>> map = new LinkedHashMap<>();
        for (TileDef tile : TILES) {
            if (tile.group() != null) {
                map.computeIfAbsent(tile.group(), ignored -> new ArrayList<>()).add(tile.index());
            }
        }
        Map<String, List<Integer>> immutable = new LinkedHashMap<>();
        for (Map.Entry<String, List<Integer>> entry : map.entrySet()) {
            immutable.put(entry.getKey(), Collections.unmodifiableList(entry.getValue()));
        }
        GROUP_TILES = Collections.unmodifiableMap(immutable);
    }

    private static final List<CardDef> CHANCE_CARDS = List.of(
            new CardDef("CH_GO", "CHANCE", "Tàu Tốc Hành Bắc Nam", "Tiến thẳng về ô Xuất Phát và nhận 200 Tr.", CardEffect.MOVE_TO, 0, 0),
            new CardDef("CH_LM81", "CHANCE", "Đỉnh Cao Sài Gòn", "Tiến tới Landmark 81 (ô 39).", CardEffect.MOVE_TO, 0, 39),
            new CardDef("CH_GA_HN", "CHANCE", "Chuyến Đi Thủ Đô", "Tiến tới Ga Hà Nội (ô 5). Nhận 200 Tr nếu qua Xuất Phát.", CardEffect.MOVE_TO, 0, 5),
            new CardDef("CH_DANANG", "CHANCE", "Lễ Hội Pháo Hoa", "Tiến tới Đà Nẵng — Cầu Rồng (ô 26). Nhận 200 Tr nếu qua Xuất Phát.", CardEffect.MOVE_TO, 0, 26),
            new CardDef("CH_BACK3", "CHANCE", "Kẹt Xe Giờ Cao Điểm", "Lùi lại 3 ô.", CardEffect.MOVE_BACK, 3, -1),
            new CardDef("CH_RAIL", "CHANCE", "Vé Tàu Khứ Hồi", "Tiến tới nhà ga gần nhất. Nếu có chủ, trả gấp đôi tiền vé.", CardEffect.NEAREST_RAILROAD, 0, -1),
            new CardDef("CH_UTIL", "CHANCE", "Kiểm Tra Hạ Tầng", "Tiến tới công ty Tiện ích gần nhất. Nếu có chủ, trả 10 lần tổng xúc xắc.", CardEffect.NEAREST_UTILITY, 0, -1),
            new CardDef("CH_TOUR", "CHANCE", "Kích Cầu Du Lịch", "Doanh thu mùa cao điểm tăng mạnh, nhận 150 Tr.", CardEffect.CASH, 150, -1),
            new CardDef("CH_DIV", "CHANCE", "Cổ Tức Đầu Năm", "Ngân hàng chi trả cổ tức 50 Tr.", CardEffect.CASH, 50, -1),
            new CardDef("CH_REPAIR", "CHANCE", "Bảo Dưỡng Đô Thị", "Nộp 25 Tr mỗi nhà phố và 100 Tr mỗi khách sạn.", CardEffect.REPAIRS, 25, 100),
            new CardDef("CH_FREE", "CHANCE", "Thẻ Bảo Lãnh", "Giữ thẻ Miễn Vào Tù để sử dụng bất cứ khi nào cần.", CardEffect.GET_OUT_OF_JAIL, 0, -1),
            new CardDef("CH_JAIL", "CHANCE", "Vi Phạm Quy Hoạch", "Đi thẳng vào Trại Tạm Giam, không nhận 200 Tr.", CardEffect.GO_TO_JAIL, 0, JAIL_TILE)
    );

    private static final List<CardDef> COMMUNITY_CARDS = List.of(
            new CardDef("CC_BANK", "COMMUNITY_CHEST", "Lỗi Đối Soát Ngân Hàng", "Khoản chênh lệch có lợi cho bạn: nhận 200 Tr.", CardEffect.CASH, 200, -1),
            new CardDef("CC_TAX_REFUND", "COMMUNITY_CHEST", "Hoàn Thuế Thu Nhập", "Bạn được hoàn thuế 20 Tr.", CardEffect.CASH, 20, -1),
            new CardDef("CC_ARCH", "COMMUNITY_CHEST", "Giải Thưởng Kiến Trúc", "Công trình xanh của bạn thắng giải: nhận 100 Tr.", CardEffect.CASH, 100, -1),
            new CardDef("CC_GIFT", "COMMUNITY_CHEST", "Mừng Tân Gia", "Thu từ đối thủ 50 Tr tiền mừng.", CardEffect.COLLECT_FROM_OPPONENT, 50, -1),
            new CardDef("CC_MED", "COMMUNITY_CHEST", "Chi Phí Y Tế", "Thanh toán viện phí 50 Tr.", CardEffect.CASH, -50, -1),
            new CardDef("CC_TUITION", "COMMUNITY_CHEST", "Học Phí Đào Tạo", "Chi phí khóa bồi dưỡng quản trị: nộp 50 Tr.", CardEffect.CASH, -50, -1),
            new CardDef("CC_REPAIR", "COMMUNITY_CHEST", "Trùng Tu Phố Cổ", "Đóng góp 40 Tr mỗi nhà phố và 115 Tr mỗi khách sạn.", CardEffect.REPAIRS, 40, 115),
            new CardDef("CC_COFFEE", "COMMUNITY_CHEST", "Xuất Khẩu Cà Phê", "Lô hàng Tây Nguyên được giá: nhận 100 Tr.", CardEffect.CASH, 100, -1),
            new CardDef("CC_CHARITY", "COMMUNITY_CHEST", "Quỹ Cộng Đồng", "Ủng hộ chương trình học bổng vùng cao: 100 Tr.", CardEffect.CASH, -100, -1),
            new CardDef("CC_FREE", "COMMUNITY_CHEST", "Thư Đề Cử Uy Tín", "Giữ thẻ Miễn Vào Tù để dùng khi bị tạm giam.", CardEffect.GET_OUT_OF_JAIL, 0, -1),
            new CardDef("CC_GO", "COMMUNITY_CHEST", "Về Đích Đầu Vòng", "Tiến về ô Xuất Phát và nhận 200 Tr.", CardEffect.MOVE_TO, 0, 0),
            new CardDef("CC_JAIL", "COMMUNITY_CHEST", "Thanh Tra Đột Xuất", "Đi thẳng vào Trại Tạm Giam, không nhận 200 Tr.", CardEffect.GO_TO_JAIL, 0, JAIL_TILE)
    );

    private VietnamMonopolyBoard() {}

    public static TileDef tile(int index) {
        return TILES.get(Math.floorMod(index, BOARD_SIZE));
    }

    public static List<TileDef> tiles() {
        return TILES;
    }

    public static List<Integer> groupTiles(String group) {
        if (group == null) {
            return List.of();
        }
        return GROUP_TILES.getOrDefault(group, List.of());
    }

    public static boolean isBuyable(TileDef tile) {
        return tile.type() == TileType.PROPERTY
                || tile.type() == TileType.RAILROAD
                || tile.type() == TileType.UTILITY;
    }

    public static List<CardDef> chanceCards() {
        return CHANCE_CARDS;
    }

    public static List<CardDef> communityCards() {
        return COMMUNITY_CARDS;
    }
}
