package com.lofi.studyroombackend.controller;

import com.lofi.studyroombackend.config.SecurityConfig;
import com.lofi.studyroombackend.dto.response.StudyAnalyticsResponse;
import com.lofi.studyroombackend.dto.response.StudySessionHistoryResponse;
import com.lofi.studyroombackend.entity.UserEntity;
import com.lofi.studyroombackend.entity.enums.StudySessionStatus;
import com.lofi.studyroombackend.exception.GlobalExceptionHandler;
import com.lofi.studyroombackend.security.JwtTokenProvider;
import com.lofi.studyroombackend.service.StudyAnalyticsService;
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

@WebMvcTest(controllers = StudyAnalyticsController.class, properties = {
        "jwt.secret=analytics-security-test-secret-at-least-32-bytes",
        "jwt.access-token-minutes=30",
        "jwt.refresh-token-days=7",
        "cors.allowed-origin=http://localhost:5174"
})
@Import({SecurityConfig.class, JwtTokenProvider.class, GlobalExceptionHandler.class})
class StudyAnalyticsControllerSecurityTest {

    @Autowired
    private MockMvc mvc;

    @Autowired
    private JwtTokenProvider tokens;

    @MockitoBean
    private StudyAnalyticsService studyAnalyticsService;

    @Test
    void endpointsRequireValidAccessToken() throws Exception {
        UserEntity user = new UserEntity();
        user.setId(UUID.randomUUID());
        user.setEmail("tien@example.test");

        mvc.perform(get("/api/study-sessions")).andExpect(status().isUnauthorized());
        mvc.perform(get("/api/analytics/study")).andExpect(status().isUnauthorized());

        // Refresh token không được chấp nhận thay access token.
        String refreshToken = tokens.generateRefreshToken(user);
        mvc.perform(get("/api/study-sessions").header("Authorization", "Bearer " + refreshToken))
                .andExpect(status().isUnauthorized());
        mvc.perform(get("/api/analytics/study").header("Authorization", "Bearer " + refreshToken))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void historyAndAnalyticsPassAuthenticatedUserAndQueryParams() throws Exception {
        UserEntity user = new UserEntity();
        user.setId(UUID.randomUUID());
        user.setEmail("tien@example.test");
        String accessToken = tokens.generateAccessToken(user);
        UUID roomId = UUID.randomUUID();

        when(studyAnalyticsService.getHistory(
                user.getId(),
                LocalDate.of(2026, 10, 20),
                LocalDate.of(2026, 10, 26),
                roomId,
                StudySessionStatus.COMPLETED,
                "Asia/Ho_Chi_Minh",
                1,
                15))
                .thenReturn(new StudySessionHistoryResponse(List.of(), 1, 15, 0, 0));

        mvc.perform(get("/api/study-sessions")
                        .header("Authorization", "Bearer " + accessToken)
                        .param("from", "2026-10-20")
                        .param("to", "2026-10-26")
                        .param("roomId", roomId.toString())
                        .param("status", "COMPLETED")
                        .param("tz", "Asia/Ho_Chi_Minh")
                        .param("page", "1")
                        .param("size", "15"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.page").value(1))
                .andExpect(jsonPath("$.size").value(15));

        verify(studyAnalyticsService).getHistory(
                user.getId(),
                LocalDate.of(2026, 10, 20),
                LocalDate.of(2026, 10, 26),
                roomId,
                StudySessionStatus.COMPLETED,
                "Asia/Ho_Chi_Minh",
                1,
                15);

        when(studyAnalyticsService.getAnalytics(
                user.getId(),
                LocalDate.of(2026, 10, 20),
                LocalDate.of(2026, 10, 26),
                "UTC"))
                .thenReturn(new StudyAnalyticsResponse(
                        LocalDate.of(2026, 10, 20),
                        LocalDate.of(2026, 10, 26),
                        "UTC",
                        0, 0, 0,
                        List.of(), List.of(), null, null));

        mvc.perform(get("/api/analytics/study")
                        .header("Authorization", "Bearer " + accessToken)
                        .param("from", "2026-10-20")
                        .param("to", "2026-10-26")
                        .param("tz", "UTC"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.timezone").value("UTC"));
    }

    @Test
    void invalidQueryParamTypeReturns400() throws Exception {
        UserEntity user = new UserEntity();
        user.setId(UUID.randomUUID());
        user.setEmail("tien@example.test");
        String accessToken = tokens.generateAccessToken(user);

        mvc.perform(get("/api/study-sessions")
                        .header("Authorization", "Bearer " + accessToken)
                        .param("roomId", "not-a-uuid"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.status").value(400));

        mvc.perform(get("/api/analytics/study")
                        .header("Authorization", "Bearer " + accessToken)
                        .param("from", "2026/10/20"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.status").value(400));
    }
}
