package com.lofi.studyroombackend.admin;

import com.lofi.studyroombackend.admin.controller.AdminAuditController;
import com.lofi.studyroombackend.admin.controller.AdminOverviewController;
import com.lofi.studyroombackend.admin.dto.AdminPageResponse;
import com.lofi.studyroombackend.admin.repository.AdminAuditLogRepository;
import com.lofi.studyroombackend.config.SecurityConfig;
import com.lofi.studyroombackend.entity.UserEntity;
import com.lofi.studyroombackend.entity.enums.UserRole;
import com.lofi.studyroombackend.exception.GlobalExceptionHandler;
import com.lofi.studyroombackend.game.CaroGameService;
import com.lofi.studyroombackend.game.engine.GameSessionService;
import com.lofi.studyroombackend.realtime.PresenceRegistry;
import com.lofi.studyroombackend.repository.RoomRepository;
import com.lofi.studyroombackend.repository.StudySessionRepository;
import com.lofi.studyroombackend.repository.UserRepository;
import com.lofi.studyroombackend.repository.WishRepository;
import com.lofi.studyroombackend.security.JwtTokenProvider;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.Pageable;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

import java.util.List;
import java.util.UUID;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@WebMvcTest(controllers = {AdminAuditController.class, AdminOverviewController.class}, properties = {
        "jwt.secret=admin-security-test-secret-key-at-least-32-bytes",
        "jwt.access-token-minutes=30",
        "jwt.refresh-token-days=7",
        "cors.allowed-origin=http://localhost:5174"
})
@Import({SecurityConfig.class, JwtTokenProvider.class, GlobalExceptionHandler.class})
class AdminSecurityTest {

    @Autowired
    private MockMvc mvc;

    @Autowired
    private JwtTokenProvider tokens;

    @MockitoBean
    private AdminAuditLogRepository auditLogRepository;
    @MockitoBean
    private UserRepository userRepository;
    @MockitoBean
    private RoomRepository roomRepository;
    @MockitoBean
    private StudySessionRepository studySessionRepository;
    @MockitoBean
    private WishRepository wishRepository;
    @MockitoBean
    private PresenceRegistry presenceRegistry;
    @MockitoBean
    private GameSessionService gameSessionService;
    @MockitoBean
    private CaroGameService caroGameService;

    @Test
    void anonymousUserReceives401OnAdminEndpoints() throws Exception {
        mvc.perform(get("/api/admin/audit-logs"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.status").value(401));
    }

    @Test
    void regularUserReceives403JsonOnAdminEndpoints() throws Exception {
        UserEntity user = new UserEntity();
        user.setId(UUID.randomUUID());
        user.setEmail("member@example.test");
        user.setRole(UserRole.USER);
        String userToken = tokens.generateAccessToken(user);

        mvc.perform(get("/api/admin/audit-logs").header("Authorization", "Bearer " + userToken))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.status").value(403));

        mvc.perform(get("/api/admin/overview").header("Authorization", "Bearer " + userToken))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.status").value(403));
    }

    @Test
    void adminUserCanAccessAdminEndpoints() throws Exception {
        UserEntity admin = new UserEntity();
        admin.setId(UUID.randomUUID());
        admin.setEmail("admin@example.test");
        admin.setRole(UserRole.ADMIN);
        String adminToken = tokens.generateAccessToken(admin);

        when(auditLogRepository.searchLogs(anyString(), anyString(), anyString(), any(Pageable.class)))
                .thenReturn(new PageImpl<>(List.of()));

        mvc.perform(get("/api/admin/audit-logs").header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items").isArray());
    }
}
