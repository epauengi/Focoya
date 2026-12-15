package com.lofi.studyroombackend.controller;

import com.lofi.studyroombackend.dto.response.BadgeListResponse;
import com.lofi.studyroombackend.dto.response.UserBadgeListResponse;
import com.lofi.studyroombackend.service.AchievementService;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.UUID;

// API danh mục huy hiệu và huy hiệu user hiện tại đã đạt (TSK-26).
@RestController
@RequestMapping("/api")
public class AchievementController {

    private final AchievementService achievementService;

    public AchievementController(AchievementService achievementService) {
        this.achievementService = achievementService;
    }

    // GET /api/badges — danh mục tất cả huy hiệu (công khai, mở trong SecurityConfig).
    @GetMapping("/badges")
    public BadgeListResponse getAllBadges() {
        return achievementService.getAllBadges();
    }

    // GET /api/users/me/badges — danh sách huy hiệu user hiện tại đã đạt (cần JWT).
    @GetMapping("/users/me/badges")
    public UserBadgeListResponse getMyBadges(@AuthenticationPrincipal UUID userId) {
        return achievementService.getMyBadges(userId);
    }
}
