package com.lofi.studyroombackend.dto.response;

import lombok.Getter;

import java.util.UUID;

// Một dòng xếp hạng trong Weekly Leaderboard (xếp theo totalMinutes, không xếp theo XP).
@Getter
public class LeaderboardEntryResponse {

    private final int rank;
    private final UUID userId;
    private final String displayName;
    private final String avatarKey;
    private final long totalMinutes;
    private final long completedSessions;
    private final int level;
    private final String levelTitle;
    private final int currentStreak;
    private final boolean currentUser;

    public LeaderboardEntryResponse(int rank,
                                    UUID userId,
                                    String displayName,
                                    String avatarKey,
                                    long totalMinutes,
                                    long completedSessions,
                                    int level,
                                    String levelTitle,
                                    int currentStreak,
                                    boolean currentUser) {
        this.rank = rank;
        this.userId = userId;
        this.displayName = displayName;
        this.avatarKey = avatarKey;
        this.totalMinutes = totalMinutes;
        this.completedSessions = completedSessions;
        this.level = level;
        this.levelTitle = levelTitle;
        this.currentStreak = currentStreak;
        this.currentUser = currentUser;
    }
}
