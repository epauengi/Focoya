package com.lofi.studyroombackend.service;

// Công thức tính Level, mốc XP lên cấp và danh hiệu dùng chung giữa GamificationService và UserService.
// Level không lưu vào DB mà suy ra động từ totalXp để tránh dữ liệu lệch nhau.
public final class GamificationCalculator {

    private GamificationCalculator() {
    }

    // Công thức đã chốt: Level = floor(sqrt(totalXp / 100.0)) + 1.
    // Ví dụ: 0..99 XP -> Lv1, 100..399 XP -> Lv2, 400..899 XP -> Lv3, 900..1599 XP -> Lv4, 1600+ -> Lv5.
    public static int calculateLevel(int totalXp) {
        int safeXp = Math.max(totalXp, 0);
        return (int) Math.floor(Math.sqrt(safeXp / 100.0)) + 1;
    }

    // Mốc XP tối thiểu của level hiện tại: Lv1 = 0, Lv2 = 100, Lv3 = 400, Lv4 = 900...
    public static int minXpForLevel(int level) {
        int safeLevel = Math.max(level, 1);
        return (safeLevel - 1) * (safeLevel - 1) * 100;
    }

    // Mốc XP cần đạt để lên level kế tiếp: Lv1 -> 100, Lv2 -> 400, Lv3 -> 900...
    public static int nextLevelXp(int level) {
        int safeLevel = Math.max(level, 1);
        return safeLevel * safeLevel * 100;
    }

    // Số XP còn thiếu để lên level kế tiếp.
    public static int xpToNextLevel(int totalXp) {
        int safeXp = Math.max(totalXp, 0);
        int level = calculateLevel(safeXp);
        return Math.max(0, nextLevelXp(level) - safeXp);
    }

    // Danh hiệu tương ứng theo level (hiển thị trên Profile / Dashboard).
    public static String levelTitle(int level) {
        if (level <= 1) return "Newbie";
        if (level == 2) return "Scholar";
        if (level == 3) return "Focus Pro";
        if (level == 4) return "Master";
        return "Legend";
    }
}
