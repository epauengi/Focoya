package com.lofi.studyroombackend.controller;

import com.lofi.studyroombackend.dto.response.DashboardHeatmapResponse;
import com.lofi.studyroombackend.dto.response.DashboardSummaryResponse;
import com.lofi.studyroombackend.dto.response.StudyAnalyticsResponse;
import com.lofi.studyroombackend.dto.response.StudySessionHistoryResponse;
import com.lofi.studyroombackend.dto.response.WeeklyLeaderboardResponse;
import com.lofi.studyroombackend.service.DashboardService;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.UUID;

// Mọi API Dashboard & Leaderboard đều yêu cầu đăng nhập (anyRequest().authenticated() trong SecurityConfig).
@RestController
@RequestMapping("/api")
public class DashboardController {

    private final DashboardService dashboardService;

    public DashboardController(DashboardService dashboardService) {
        this.dashboardService = dashboardService;
    }

    // GET /api/dashboard/summary?tz=Asia/Ho_Chi_Minh
    @GetMapping("/dashboard/summary")
    public DashboardSummaryResponse getSummary(
            @AuthenticationPrincipal UUID userId,
            @RequestParam(required = false) String tz) {
        return dashboardService.getSummary(userId, tz);
    }

    // GET /api/dashboard/study-time?days=7&tz=Asia/Ho_Chi_Minh
    @GetMapping("/dashboard/study-time")
    public StudyAnalyticsResponse getStudyTime(
            @AuthenticationPrincipal UUID userId,
            @RequestParam(defaultValue = "7") int days,
            @RequestParam(required = false) String tz) {
        return dashboardService.getStudyTime(userId, days, tz);
    }

    // GET /api/dashboard/heatmap?days=90&tz=Asia/Ho_Chi_Minh
    @GetMapping("/dashboard/heatmap")
    public DashboardHeatmapResponse getHeatmap(
            @AuthenticationPrincipal UUID userId,
            @RequestParam(defaultValue = "90") int days,
            @RequestParam(required = false) String tz) {
        return dashboardService.getHeatmap(userId, days, tz);
    }

    // GET /api/dashboard/recent-sessions?limit=5&tz=Asia/Ho_Chi_Minh
    @GetMapping("/dashboard/recent-sessions")
    public StudySessionHistoryResponse getRecentSessions(
            @AuthenticationPrincipal UUID userId,
            @RequestParam(defaultValue = "5") int limit,
            @RequestParam(required = false) String tz) {
        return dashboardService.getRecentSessions(userId, limit, tz);
    }

    // GET /api/leaderboard/weekly?limit=20&tz=Asia/Ho_Chi_Minh
    @GetMapping("/leaderboard/weekly")
    public WeeklyLeaderboardResponse getWeeklyLeaderboard(
            @AuthenticationPrincipal UUID userId,
            @RequestParam(defaultValue = "20") int limit,
            @RequestParam(required = false) String tz) {
        return dashboardService.getWeeklyLeaderboard(userId, limit, tz);
    }
}
