package com.lofi.studyroombackend.admin;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.lofi.studyroombackend.admin.controller.AdminGamificationController;
import com.lofi.studyroombackend.admin.service.AdminAuditService;
import com.lofi.studyroombackend.admin.service.AdminUserService;
import com.lofi.studyroombackend.config.DataSeeder;
import com.lofi.studyroombackend.entity.CharacterItemEntity;
import com.lofi.studyroombackend.entity.GamificationProfileEntity;
import com.lofi.studyroombackend.entity.RoomEntity;
import com.lofi.studyroombackend.entity.StudySessionEntity;
import com.lofi.studyroombackend.entity.UserEntity;
import com.lofi.studyroombackend.entity.enums.StudySessionStatus;
import com.lofi.studyroombackend.entity.enums.UserRole;
import com.lofi.studyroombackend.entity.enums.UserStatus;
import com.lofi.studyroombackend.game.CaroGameService;
import com.lofi.studyroombackend.game.engine.GameSessionService;
import com.lofi.studyroombackend.realtime.RoomPresenceService;
import com.lofi.studyroombackend.repository.BadgeRepository;
import com.lofi.studyroombackend.repository.CharacterItemRepository;
import com.lofi.studyroombackend.repository.GamificationProfileRepository;
import com.lofi.studyroombackend.repository.RoomRepository;
import com.lofi.studyroombackend.repository.StudySessionRepository;
import com.lofi.studyroombackend.repository.UserBadgeRepository;
import com.lofi.studyroombackend.repository.UserCharacterItemRepository;
import com.lofi.studyroombackend.repository.UserRepository;
import com.lofi.studyroombackend.repository.WishRepository;
import com.lofi.studyroombackend.security.UserAccessGuard;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;

import java.time.Instant;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class AdminServiceTest {

    @Test
    void preventsAdminFromSelfDemotionAndLastAdminDemotion() {
        UserRepository userRepo = mock(UserRepository.class);
        AdminAuditService auditService = mock(AdminAuditService.class);
        UserAccessGuard guard = mock(UserAccessGuard.class);
        AdminUserService service = new AdminUserService(
                userRepo,
                mock(GamificationProfileRepository.class),
                mock(StudySessionRepository.class),
                mock(RoomRepository.class),
                mock(WishRepository.class),
                mock(UserBadgeRepository.class),
                mock(BadgeRepository.class),
                mock(UserCharacterItemRepository.class),
                mock(CharacterItemRepository.class),
                guard,
                mock(RoomPresenceService.class),
                mock(GameSessionService.class),
                mock(CaroGameService.class),
                auditService
        );

        UUID actorId = UUID.randomUUID();
        assertThatThrownBy(() -> service.updateRole(actorId, actorId, UserRole.USER, "Thử tự hạ quyền"))
                .isInstanceOf(ResponseStatusException.class)
                .satisfies(ex -> assertThat(((ResponseStatusException) ex).getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST));

        UUID targetId = UUID.randomUUID();
        UserEntity lastAdmin = new UserEntity();
        lastAdmin.setId(targetId);
        lastAdmin.setEmail("only@admin.test");
        lastAdmin.setDisplayName("Only Admin");
        lastAdmin.setRole(UserRole.ADMIN);
        lastAdmin.setStatus(UserStatus.ACTIVE);
        when(userRepo.findByIdForUpdate(targetId)).thenReturn(Optional.of(lastAdmin));
        when(userRepo.countByRoleAndStatus(UserRole.ADMIN, UserStatus.ACTIVE)).thenReturn(1L);

        assertThatThrownBy(() -> service.updateRole(actorId, targetId, UserRole.USER, "Hạ quyền admin cuối"))
                .isInstanceOf(ResponseStatusException.class)
                .satisfies(ex -> assertThat(((ResponseStatusException) ex).getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST));
    }

    @Test
    void suspendingUserBumpsTokenVersionEvictsCacheAndKicksLiveSessions() {
        UserRepository userRepo = mock(UserRepository.class);
        GamificationProfileRepository gpRepo = mock(GamificationProfileRepository.class);
        StudySessionRepository ssRepo = mock(StudySessionRepository.class);
        RoomRepository roomRepo = mock(RoomRepository.class);
        UserAccessGuard guard = mock(UserAccessGuard.class);
        RoomPresenceService presence = mock(RoomPresenceService.class);
        GameSessionService games = mock(GameSessionService.class);
        CaroGameService caro = mock(CaroGameService.class);
        AdminAuditService auditService = mock(AdminAuditService.class);

        AdminUserService service = new AdminUserService(
                userRepo, gpRepo, ssRepo, roomRepo,
                mock(WishRepository.class), mock(UserBadgeRepository.class), mock(BadgeRepository.class),
                mock(UserCharacterItemRepository.class), mock(CharacterItemRepository.class),
                guard, presence, games, caro, auditService
        );

        UUID actorId = UUID.randomUUID();
        UUID targetId = UUID.randomUUID();
        UserEntity target = new UserEntity();
        target.setId(targetId);
        target.setEmail("spam@example.test");
        target.setDisplayName("Spammer");
        target.setRole(UserRole.USER);
        target.setStatus(UserStatus.ACTIVE);
        target.setTokenVersion(2);

        when(userRepo.findByIdForUpdate(targetId)).thenReturn(Optional.of(target));
        when(userRepo.save(any(UserEntity.class))).thenAnswer(inv -> inv.getArgument(0));
        when(gpRepo.findByUserId(targetId)).thenReturn(Optional.empty());

        var result = service.updateStatus(actorId, targetId, UserStatus.SUSPENDED, null, "Spam chat nhiều lần");

        assertThat(result.status()).isEqualTo(UserStatus.SUSPENDED);
        assertThat(target.getTokenVersion()).isEqualTo(3);
        verify(guard).evict(targetId);
        verify(presence).kickUserEverywhere(any(), any());
        verify(games).kickUserEverywhere(any(), any());
        verify(caro).kickUserEverywhere(any(), any());
        verify(auditService).record(any(), any(), any(), any(), any(), any());
    }

    @Test
    void revokeStudySessionCancelsAndRollsBackXpAndCoinsFlooredAtZero() {
        StudySessionRepository ssRepo = mock(StudySessionRepository.class);
        UserRepository userRepo = mock(UserRepository.class);
        GamificationProfileRepository gpRepo = mock(GamificationProfileRepository.class);
        AdminAuditService auditService = mock(AdminAuditService.class);

        AdminGamificationController controller = new AdminGamificationController(
                mock(BadgeRepository.class),
                mock(UserBadgeRepository.class),
                ssRepo,
                gpRepo,
                userRepo,
                auditService
        );

        UUID actorId = UUID.randomUUID();
        UUID userId = UUID.randomUUID();
        UUID sessionId = UUID.randomUUID();
        UserEntity user = new UserEntity();
        user.setId(userId);
        user.setEmail("u@example.test");
        user.setDisplayName("User");
        RoomEntity room = new RoomEntity();
        room.setId(UUID.randomUUID());
        room.setName("Cafe");

        StudySessionEntity session = new StudySessionEntity();
        session.setId(sessionId);
        session.setUser(user);
        session.setRoom(room);
        session.setStatus(StudySessionStatus.COMPLETED);
        session.setDurationMinutes(60);
        session.setXpEarned(60);
        session.setStartedAt(Instant.now().minusSeconds(3600));

        GamificationProfileEntity gp = new GamificationProfileEntity();
        gp.setUser(user);
        gp.setTotalXp(40);
        gp.setFocusCoins(200);

        when(ssRepo.findById(sessionId)).thenReturn(Optional.of(session));
        when(userRepo.findByIdForUpdate(userId)).thenReturn(Optional.of(user));
        when(gpRepo.findByUserId(userId)).thenReturn(Optional.of(gp));
        when(ssRepo.save(any(StudySessionEntity.class))).thenAnswer(inv -> inv.getArgument(0));

        var response = controller.revokeSession(actorId, sessionId,
                new AdminGamificationController.RevokeSessionRequest("Treo máy gian lận BXH"));

        assertThat(response.status()).isEqualTo(StudySessionStatus.CANCELLED);
        assertThat(response.xpEarned()).isZero();
        assertThat(gp.getTotalXp()).isZero();
        assertThat(gp.getFocusCoins()).isZero();
        verify(gpRepo).save(gp);
        verify(auditService).record(any(), any(), any(), any(), any(), any());
    }

    @Test
    void dataSeederPreservesAdminEditsToExistingCharacterItems() {
        RoomRepository roomRepo = mock(RoomRepository.class);
        BadgeRepository badgeRepo = mock(BadgeRepository.class);
        CharacterItemRepository itemRepo = mock(CharacterItemRepository.class);
        when(roomRepo.findByNameAndVisibility(any(), any())).thenReturn(Optional.empty());
        when(badgeRepo.existsByCode(any())).thenReturn(true);

        CharacterItemEntity edited = new CharacterItemEntity();
        edited.setCode("skin_doraemon");
        edited.setPriceCoins(9999);
        when(itemRepo.findByCode("skin_doraemon")).thenReturn(Optional.of(edited));
        when(itemRepo.findByCode(org.mockito.ArgumentMatchers.argThat(c -> !"skin_doraemon".equals(c))))
                .thenReturn(Optional.empty());

        DataSeeder seeder = new DataSeeder(roomRepo, badgeRepo, itemRepo, null);
        seeder.run();

        assertThat(edited.getPriceCoins()).isEqualTo(9999);
        verify(itemRepo, never()).save(edited);
    }

    @Test
    void auditServiceRejectsShortReasons() {
        assertThatThrownBy(() -> AdminAuditService.requireReason("abc", null))
                .isInstanceOf(ResponseStatusException.class)
                .satisfies(ex -> assertThat(((ResponseStatusException) ex).getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST));
        assertThat(new ObjectMapper()).isNotNull();
    }
}
