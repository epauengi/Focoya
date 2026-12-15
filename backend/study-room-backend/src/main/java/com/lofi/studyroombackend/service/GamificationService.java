package com.lofi.studyroombackend.service;

import com.lofi.studyroombackend.dto.request.UpdateDailyGoalRequest;
import com.lofi.studyroombackend.dto.response.DailyGoalResponse;
import com.lofi.studyroombackend.dto.response.GamificationProfileResponse;

import java.util.UUID;

public interface GamificationService {

    // Lấy thông tin XP, level, streak và tiến độ daily goal của user hiện tại.
    GamificationProfileResponse getMyGamification(UUID currentUserId, String timezone);

    // Cập nhật mục tiêu số phút học mỗi ngày (dailyGoalMinutes).
    DailyGoalResponse updateDailyGoal(UUID currentUserId, UpdateDailyGoalRequest request);

    // Ghi nhận phiên học vừa COMPLETED: cộng XP, cập nhật streak và thưởng bonus nếu vừa chạm daily goal lần đầu trong ngày.
    void recordCompletedSession(UUID userId, int durationMinutes, int xpEarned);
}
