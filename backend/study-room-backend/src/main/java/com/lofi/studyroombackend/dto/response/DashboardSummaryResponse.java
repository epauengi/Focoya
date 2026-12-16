package com.lofi.studyroombackend.dto.response;

import lombok.Getter;

// Số liệu tổng quan cho trang Dashboard cá nhân (GET /api/dashboard/summary).
@Getter
public class DashboardSummaryResponse {

    private final String timezone;
    private final long todayMinutes;
    private final long weekMinutes;
    private final long totalMinutes;
    private final long totalCompletedSessions;
    private final int totalXp;
    private final int level;
    private final String levelTitle;
    private final int currentLevelMinXp;
    private final int nextLevelXp;
    private final int xpToNextLevel;
    private final int currentStreak;
    private final int longestStreak;
    private final int dailyGoalMinutes;
    private final boolean dailyGoalReached;
    private final int weeklyGoalMinutes;
    private final boolean weeklyGoalReached;
    private final long badgesCount;
    private final FavoriteRoomStatResponse favoriteRoom;
    private final PeakHourStatResponse peakHour;

    public DashboardSummaryResponse(String timezone,
                                    long todayMinutes,
                                    long weekMinutes,
                                    long totalMinutes,
                                    long totalCompletedSessions,
                                    GamificationProfileResponse gamification,
                                    long badgesCount,
                                    FavoriteRoomStatResponse favoriteRoom,
                                    PeakHourStatResponse peakHour) {
        this.timezone = timezone;
        this.todayMinutes = Math.max(todayMinutes, 0L);
        this.weekMinutes = Math.max(weekMinutes, 0L);
        this.totalMinutes = Math.max(totalMinutes, 0L);
        this.totalCompletedSessions = Math.max(totalCompletedSessions, 0L);
        this.totalXp = gamification.getTotalXp();
        this.level = gamification.getLevel();
        this.levelTitle = gamification.getLevelTitle();
        this.currentLevelMinXp = gamification.getCurrentLevelMinXp();
        this.nextLevelXp = gamification.getNextLevelXp();
        this.xpToNextLevel = gamification.getXpToNextLevel();
        this.currentStreak = gamification.getCurrentStreak();
        this.longestStreak = gamification.getLongestStreak();
        this.dailyGoalMinutes = gamification.getDailyGoalMinutes();
        this.dailyGoalReached = this.todayMinutes >= this.dailyGoalMinutes;
        this.weeklyGoalMinutes = this.dailyGoalMinutes * 7;
        this.weeklyGoalReached = this.weekMinutes >= this.weeklyGoalMinutes;
        this.badgesCount = Math.max(badgesCount, 0L);
        this.favoriteRoom = favoriteRoom;
        this.peakHour = peakHour;
    }
}
