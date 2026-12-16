package com.lofi.studyroombackend.service;

import com.lofi.studyroombackend.dto.response.DashboardHeatmapResponse;
import com.lofi.studyroombackend.dto.response.DashboardSummaryResponse;
import com.lofi.studyroombackend.dto.response.StudyAnalyticsResponse;
import com.lofi.studyroombackend.dto.response.StudySessionHistoryResponse;
import com.lofi.studyroombackend.dto.response.WeeklyLeaderboardResponse;

import java.util.UUID;

public interface DashboardService {

    // Tổng quan Dashboard cá nhân (hôm nay, tuần này, tổng, XP/level, streak, goal, badges, favoriteRoom, peakHour).
    DashboardSummaryResponse getSummary(UUID currentUserId, String timezone);

    // Dữ liệu biểu đồ thời gian học trong N ngày gần nhất (mặc định 7 ngày).
    StudyAnalyticsResponse getStudyTime(UUID currentUserId, int days, String timezone);

    // Dữ liệu heatmap hoạt động trong N ngày gần nhất (mặc định 90 ngày, có intensity 0..4).
    DashboardHeatmapResponse getHeatmap(UUID currentUserId, int days, String timezone);

    // Danh sách phiên học gần nhất trên Dashboard (mặc định 5 phiên).
    StudySessionHistoryResponse getRecentSessions(UUID currentUserId, int limit, String timezone);

    // Bảng xếp hạng tuần hiện tại theo tổng phút tập trung COMPLETED (không xếp theo XP).
    WeeklyLeaderboardResponse getWeeklyLeaderboard(UUID currentUserId, int limit, String timezone);
}
