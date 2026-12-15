package com.lofi.studyroombackend.controller;

import com.lofi.studyroombackend.dto.request.UpdateDailyGoalRequest;
import com.lofi.studyroombackend.dto.response.DailyGoalResponse;
import com.lofi.studyroombackend.dto.response.GamificationProfileResponse;
import com.lofi.studyroombackend.service.GamificationService;
import jakarta.validation.Valid;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.UUID;

// Mọi API ở đây đều yêu cầu đăng nhập (anyRequest().authenticated() trong SecurityConfig).
// XP chỉ được cộng ở backend qua StudySessionCompletedEvent, không có endpoint cho client tự gửi XP.
@RestController
@RequestMapping("/api/gamification")
public class GamificationController {

    private final GamificationService gamificationService;

    public GamificationController(GamificationService gamificationService) {
        this.gamificationService = gamificationService;
    }

    // GET /api/gamification/me?tz=Asia/Ho_Chi_Minh
    @GetMapping("/me")
    public GamificationProfileResponse getMyGamification(
            @AuthenticationPrincipal UUID userId,
            @RequestParam(required = false) String tz) {
        return gamificationService.getMyGamification(userId, tz);
    }

    // PATCH /api/gamification/me/goal  — body: { "dailyGoalMinutes": 90 }
    @PatchMapping("/me/goal")
    public DailyGoalResponse updateDailyGoal(
            @AuthenticationPrincipal UUID userId,
            @Valid @RequestBody UpdateDailyGoalRequest request) {
        return gamificationService.updateDailyGoal(userId, request);
    }
}
