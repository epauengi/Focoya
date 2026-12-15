package com.lofi.studyroombackend.controller;

import com.lofi.studyroombackend.config.SecurityConfig;
import com.lofi.studyroombackend.dto.response.BadgeListResponse;
import com.lofi.studyroombackend.dto.response.UserBadgeListResponse;
import com.lofi.studyroombackend.entity.UserEntity;
import com.lofi.studyroombackend.exception.GlobalExceptionHandler;
import com.lofi.studyroombackend.security.JwtTokenProvider;
import com.lofi.studyroombackend.service.AchievementService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

import java.util.List;
import java.util.UUID;

import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@WebMvcTest(controllers = AchievementController.class, properties = {
        "jwt.secret=achievement-security-test-secret-at-least-32-bytes",
        "jwt.access-token-minutes=30",
        "jwt.refresh-token-days=7",
        "cors.allowed-origin=http://localhost:5174"
})
@Import({SecurityConfig.class, JwtTokenProvider.class, GlobalExceptionHandler.class})
class AchievementControllerSecurityTest {

    @Autowired
    private MockMvc mvc;

    @Autowired
    private JwtTokenProvider tokens;

    @MockitoBean
    private AchievementService achievementService;

    @Test
    void badgeCatalogIsPublicWhileMyBadgesRequiresAccessToken() throws Exception {
        when(achievementService.getAllBadges()).thenReturn(new BadgeListResponse(List.of()));

        mvc.perform(get("/api/badges"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.badges").isArray());

        UserEntity user = new UserEntity();
        user.setId(UUID.randomUUID());
        user.setEmail("tien@example.test");

        mvc.perform(get("/api/users/me/badges")).andExpect(status().isUnauthorized());

        mvc.perform(get("/api/users/me/badges")
                        .header("Authorization", "Bearer " + tokens.generateRefreshToken(user)))
                .andExpect(status().isUnauthorized());

        when(achievementService.getMyBadges(user.getId())).thenReturn(new UserBadgeListResponse(List.of()));

        mvc.perform(get("/api/users/me/badges")
                        .header("Authorization", "Bearer " + tokens.generateAccessToken(user)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.badges").isArray());

        verify(achievementService).getMyBadges(user.getId());
    }
}
