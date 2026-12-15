package com.lofi.studyroombackend.repository;

import java.util.UUID;

// Projection cho query bảng xếp hạng tuần (GROUP BY user) để không phải kéo toàn bộ entity vào RAM.
public interface WeeklyLeaderboardRow {

    UUID getUserId();

    String getDisplayName();

    String getAvatarKey();

    long getTotalMinutes();

    long getCompletedSessions();
}
