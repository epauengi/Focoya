package com.lofi.studyroombackend.controller;

import com.lofi.studyroombackend.config.SecurityConfig;
import com.lofi.studyroombackend.dto.request.UpdateDailyGoalRequest;
import com.lofi.studyroombackend.dto.response.DailyGoalResponse;
import com.lofi.studyroombackend.dto.response.GamificationProfileResponse;
import com.lofi.studyroombackend.entity.UserEntity;
import com.lofi.studyroombackend.exception.GlobalExceptionHandler;
import com.lofi.studyroombackend.security.JwtTokenProvider;
import com.lofi.studyroombackend.service.GamificationService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

import java.time.LocalDate;
import java.util.UUID;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@WebMvcTest(controllers = GamificationController.class, properties = {
        "jwt.secret=gamification-security-test-secret-at-least-32-bytes",
        "jwt.access-token-minutes=30",
        "jwt.refresh-token-days=7",
        "cors.allowed-origin=http://localhost:5174"
})
@Import({SecurityConfig.class, JwtTokenProvider.class, GlobalExceptionHandler.class})
class GamificationControllerSecurityTest {

    @Autowired
    private MockMvc mvc;

    @Autowired
    private JwtTokenProvider tokens;

    @MockitoBean
    private GamificationService gamificationService;

    @Test
    void endpointsRequireValidAccessToken() throws Exception {
        UserEntity user = new UserEntity();
        user.setId(UUID.randomUUID());
        user.setEmail("tien@example.test");
        String refreshToken = tokens.generateRefreshToken(user);

        mvc.perform(get("/api/gamification/me")).andExpect(status().isUnauthorized());
        mvc.perform(patch("/api/gamification/me/goal")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"dailyGoalMinutes\":60}"))
                .andExpect(status().isUnauthorized());

        mvc.perform(get("/api/gamification/me")
                        .header("Authorization", "Bearer " + refreshToken))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void getAndPatchGoalWorkWithValidAccessToken() throws Exception {
        UserEntity user = new UserEntity();
        user.setId(UUID.randomUUID());
        user.setEmail("tien@example.test");
        String accessToken = tokens.generateAccessToken(user);

        when(gamificationService.getMyGamification(user.getId(), "Asia/Ho_Chi_Minh"))
                .thenReturn(new GamificationProfileResponse(
                        120, 3, 5, LocalDate.of(2026, 10, 26), 60, 45));

        mvc.perform(get("/api/gamification/me")
                        .header("Authorization", "Bearer " + accessToken)
                        .param("tz", "Asia/Ho_Chi_Minh"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalXp").value(120))
                .andExpect(jsonPath("$.level").value(2))
                .andExpect(jsonPath("$.levelTitle").value("Scholar"))
                .andExpect(jsonPath("$.dailyGoalReached").value(false));

        when(gamificationService.updateDailyGoal(eq(user.getId()), any(UpdateDailyGoalRequest.class)))
                .thenReturn(new DailyGoalResponse(90));

        mvc.perform(patch("/api/gamification/me/goal")
                        .header("Authorization", "Bearer " + accessToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"dailyGoalMinutes\":90}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.dailyGoalMinutes").value(90));

        verify(gamificationService).updateDailyGoal(eq(user.getId()), any(UpdateDailyGoalRequest.class));
    }

    @Test
    void updateDailyGoalRejectsOutOfRangeValuesWith400() throws Exception {
        UserEntity user = new UserEntity();
        user.setId(UUID.randomUUID());
        user.setEmail("tien@example.test");
        String accessToken = tokens.generateAccessToken(user);

        mvc.perform(patch("/api/gamification/me/goal")
                        .header("Authorization", "Bearer " + accessToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"dailyGoalMinutes\":10}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.status").value(400));

        mvc.perform(patch("/api/gamification/me/goal")
                        .header("Authorization", "Bearer " + accessToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"dailyGoalMinutes\":800}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.status").value(400));

        mvc.perform(patch("/api/gamification/me/goal")
                        .header("Authorization", "Bearer " + accessToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.status").value(400));
    }
}
