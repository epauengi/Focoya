package com.lofi.studyroombackend.dto.response;

import com.lofi.studyroombackend.service.GamificationCalculator;
import lombok.Getter;

import java.time.LocalDate;

// Hồ sơ gamification đầy đủ cho GET /api/gamification/me.
// Level và các mốc XP lên cấp được tính động từ totalXp qua GamificationCalculator.
@Getter
public class GamificationProfileResponse {

    private final int totalXp;
    private final int level;
    private final String levelTitle;
    private final int currentLevelMinXp;
    private final int nextLevelXp;
    private final int xpToNextLevel;
    private final int currentStreak;
    private final int longestStreak;
    private final LocalDate lastStudyDate;
    private final int dailyGoalMinutes;
    private final long todayStudyMinutes;
    private final boolean dailyGoalReached;
    private final int focusCoins;

    public GamificationProfileResponse(int totalXp,
                                       int currentStreak,
                                       int longestStreak,
                                       LocalDate lastStudyDate,
                                       int dailyGoalMinutes,
                                       long todayStudyMinutes) {
        this(totalXp, currentStreak, longestStreak, lastStudyDate, dailyGoalMinutes, todayStudyMinutes, 0);
    }

    public GamificationProfileResponse(int totalXp,
                                       int currentStreak,
                                       int longestStreak,
                                       LocalDate lastStudyDate,
                                       int dailyGoalMinutes,
                                       long todayStudyMinutes,
                                       int focusCoins) {
        int safeXp = Math.max(totalXp, 0);
        int computedLevel = GamificationCalculator.calculateLevel(safeXp);
        this.totalXp = safeXp;
        this.level = computedLevel;
        this.levelTitle = GamificationCalculator.levelTitle(computedLevel);
        this.currentLevelMinXp = GamificationCalculator.minXpForLevel(computedLevel);
        this.nextLevelXp = GamificationCalculator.nextLevelXp(computedLevel);
        this.xpToNextLevel = GamificationCalculator.xpToNextLevel(safeXp);
        this.currentStreak = Math.max(currentStreak, 0);
        this.longestStreak = Math.max(longestStreak, 0);
        this.lastStudyDate = lastStudyDate;
        this.dailyGoalMinutes = dailyGoalMinutes;
        this.todayStudyMinutes = Math.max(todayStudyMinutes, 0L);
        this.dailyGoalReached = this.todayStudyMinutes >= dailyGoalMinutes;
        this.focusCoins = Math.max(focusCoins, 0);
    }
}
