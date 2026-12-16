package com.lofi.studyroombackend.controller;

import com.lofi.studyroombackend.config.SecurityConfig;
import com.lofi.studyroombackend.dto.response.DashboardHeatmapResponse;
import com.lofi.studyroombackend.dto.response.DashboardSummaryResponse;
import com.lofi.studyroombackend.dto.response.GamificationProfileResponse;
import com.lofi.studyroombackend.dto.response.StudyAnalyticsResponse;
import com.lofi.studyroombackend.dto.response.StudySessionHistoryResponse;
import com.lofi.studyroombackend.dto.response.WeeklyLeaderboardResponse;
import com.lofi.studyroombackend.entity.UserEntity;
import com.lofi.studyroombackend.exception.GlobalExceptionHandler;
import com.lofi.studyroombackend.security.JwtTokenProvider;
import com.lofi.studyroombackend.service.DashboardService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@WebMvcTest(controllers = DashboardController.class, properties = {
        "jwt.secret=dashboard-security-test-secret-at-least-32-bytes",
        "jwt.access-token-minutes=30",
        "jwt.refresh-token-days=7",
        "cors.allowed-origin=http://localhost:5174"
})
@Import({SecurityConfig.class, JwtTokenProvider.class, GlobalExceptionHandler.class})
class DashboardControllerSecurityTest {

    @Autowired
    private MockMvc mvc;

    @Autowired
    private JwtTokenProvider tokens;

    @MockitoBean
    private DashboardService dashboardService;

    @Test
    void allDashboardAndLeaderboardEndpointsRequireValidAccessToken() throws Exception {
        UserEntity user = new UserEntity();
        user.setId(UUID.randomUUID());
        user.setEmail("tien@example.test");
        String refresh = tokens.generateRefreshToken(user);

        for (String path : List.of(
                "/api/dashboard/summary",
                "/api/dashboard/study-time",
                "/api/dashboard/heatmap",
                "/api/dashboard/recent-sessions",
                "/api/leaderboard/weekly")) {
            mvc.perform(get(path)).andExpect(status().isUnauthorized());
            mvc.perform(get(path).header("Authorization", "Bearer " + refresh))
                    .andExpect(status().isUnauthorized());
        }
    }

    @Test
    void allFiveEndpointsSucceedWithValidAccessToken() throws Exception {
        UserEntity user = new UserEntity();
        user.setId(UUID.randomUUID());
        user.setEmail("tien@example.test");
        String access = tokens.generateAccessToken(user);

        GamificationProfileResponse gamification = new GamificationProfileResponse(
                100, 2, 3, LocalDate.of(2026, 10, 28), 60, 25);
        when(dashboardService.getSummary(user.getId(), "Asia/Ho_Chi_Minh"))
                .thenReturn(new DashboardSummaryResponse(
                        "Asia/Ho_Chi_Minh", 25, 100, 200, 8, gamification, 2, null, null));
        when(dashboardService.getStudyTime(user.getId(), 14, null))
                .thenReturn(new StudyAnalyticsResponse(
                        LocalDate.of(2026, 10, 15), LocalDate.of(2026, 10, 28), "Asia/Ho_Chi_Minh",
                        100, 4, 100, List.of(), List.of(), null, null));
        when(dashboardService.getHeatmap(user.getId(), 30, null))
                .thenReturn(new DashboardHeatmapResponse(
                        LocalDate.of(2026, 9, 29), LocalDate.of(2026, 10, 28), "Asia/Ho_Chi_Minh",
                        100, 4, List.of()));
        when(dashboardService.getRecentSessions(user.getId(), 5, null))
                .thenReturn(new StudySessionHistoryResponse(List.of(), 0, 5, 0, 0));
        when(dashboardService.getWeeklyLeaderboard(user.getId(), 10, null))
                .thenReturn(new WeeklyLeaderboardResponse(
                        LocalDate.of(2026, 10, 26), LocalDate.of(2026, 11, 1), "Asia/Ho_Chi_Minh",
                        List.of(), null));

        mvc.perform(get("/api/dashboard/summary")
                        .header("Authorization", "Bearer " + access)
                        .param("tz", "Asia/Ho_Chi_Minh"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.level").value(2));

        mvc.perform(get("/api/dashboard/study-time")
                        .header("Authorization", "Bearer " + access)
                        .param("days", "14"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalMinutes").value(100));

        mvc.perform(get("/api/dashboard/heatmap")
                        .header("Authorization", "Bearer " + access)
                        .param("days", "30"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.activeDays").value(4));

        mvc.perform(get("/api/dashboard/recent-sessions")
                        .header("Authorization", "Bearer " + access))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.size").value(5));

        mvc.perform(get("/api/leaderboard/weekly")
                        .header("Authorization", "Bearer " + access)
                        .param("limit", "10"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.entries").isArray());

        verify(dashboardService).getWeeklyLeaderboard(user.getId(), 10, null);
    }
}
