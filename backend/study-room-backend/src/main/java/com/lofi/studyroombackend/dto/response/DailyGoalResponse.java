package com.lofi.studyroombackend.dto.response;

import lombok.Getter;

// Phản hồi cho PATCH /api/gamification/me/goal.
@Getter
public class DailyGoalResponse {

    private final int dailyGoalMinutes;

    public DailyGoalResponse(int dailyGoalMinutes) {
        this.dailyGoalMinutes = dailyGoalMinutes;
    }
}
