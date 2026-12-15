package com.lofi.studyroombackend.service;

import com.lofi.studyroombackend.dto.response.BadgeListResponse;
import com.lofi.studyroombackend.dto.response.UserBadgeListResponse;
import com.lofi.studyroombackend.entity.BadgeEntity;
import com.lofi.studyroombackend.entity.GamificationProfileEntity;
import com.lofi.studyroombackend.entity.UserBadgeEntity;
import com.lofi.studyroombackend.entity.UserEntity;
import com.lofi.studyroombackend.entity.enums.StudySessionStatus;
import com.lofi.studyroombackend.repository.BadgeRepository;
import com.lofi.studyroombackend.repository.GamificationProfileRepository;
import com.lofi.studyroombackend.repository.StudySessionRepository;
import com.lofi.studyroombackend.repository.UserBadgeRepository;
import com.lofi.studyroombackend.repository.UserRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class AchievementServiceTest {

    // 17:30 UTC = 00:30 giờ Việt Nam (nằm trong khung Night Owl 00:00-04:59)
    private static final Clock NIGHT_VN_CLOCK = Clock.fixed(Instant.parse("2026-10-25T17:30:00Z"), ZoneOffset.UTC);
    // 08:00 UTC = 15:00 giờ Việt Nam (ban ngày)
    private static final Clock DAY_VN_CLOCK = Clock.fixed(Instant.parse("2026-10-26T08:00:00Z"), ZoneOffset.UTC);

    @Mock
    private BadgeRepository badgeRepository;

    @Mock
    private UserBadgeRepository userBadgeRepository;

    @Mock
    private StudySessionRepository studySessionRepository;

    @Mock
    private GamificationProfileRepository gamificationProfileRepository;

    @Mock
    private UserRepository userRepository;

    private UserEntity user;

    @BeforeEach
    void setUp() {
        user = new UserEntity();
        user.setId(UUID.randomUUID());
        user.setEmail("tien@example.test");
    }

    @Test
    void evaluateAndUnlockBadges_unlocksAllQualifyingBadgesIncludingNightOwl() {
        AchievementServiceImpl service = new AchievementServiceImpl(
                badgeRepository, userBadgeRepository, studySessionRepository,
                gamificationProfileRepository, userRepository, NIGHT_VN_CLOCK);

        BadgeEntity firstStep = badge("FIRST_STEP", "COMPLETED_SESSIONS", 1);
        BadgeEntity onFire = badge("ON_FIRE", "STREAK_DAYS", 7);
        BadgeEntity nightOwl = badge("NIGHT_OWL", "NIGHT_OWL_SESSION", 1);
        BadgeEntity speedRunner = badge("SPEED_RUNNER", "DAILY_COMPLETED_SESSIONS", 10);
        BadgeEntity focusMaster = badge("FOCUS_MASTER", "TOTAL_STUDY_MINUTES", 600);

        GamificationProfileEntity profile = new GamificationProfileEntity();
        profile.setUser(user);
        profile.setCurrentStreak(7);
        profile.setLongestStreak(7);

        when(badgeRepository.findAllByOrderByCodeAsc())
                .thenReturn(List.of(firstStep, focusMaster, nightOwl, onFire, speedRunner));
        when(userBadgeRepository.findUnlockedBadgeIdsByUserId(user.getId())).thenReturn(Set.of());
        when(userRepository.findById(user.getId())).thenReturn(Optional.of(user));
        when(studySessionRepository.countByUserIdAndStatus(user.getId(), StudySessionStatus.COMPLETED))
                .thenReturn(12L);
        when(gamificationProfileRepository.findByUserId(user.getId())).thenReturn(Optional.of(profile));
        when(studySessionRepository.sumDurationMinutes(user.getId(), StudySessionStatus.COMPLETED))
                .thenReturn(620L);
        when(studySessionRepository.countByUserIdAndStatusInRange(
                eq(user.getId()), eq(StudySessionStatus.COMPLETED), any(Instant.class), any(Instant.class)))
                .thenReturn(10L);

        List<BadgeEntity> unlocked = service.evaluateAndUnlockBadges(user.getId());

        assertEquals(5, unlocked.size());
        verify(userBadgeRepository, times(5)).save(any(UserBadgeEntity.class));
    }

    @Test
    void evaluateAndUnlockBadges_doesNotUnlockNightOwlDuringDaytime() {
        AchievementServiceImpl service = new AchievementServiceImpl(
                badgeRepository, userBadgeRepository, studySessionRepository,
                gamificationProfileRepository, userRepository, DAY_VN_CLOCK);

        BadgeEntity nightOwl = badge("NIGHT_OWL", "NIGHT_OWL_SESSION", 1);

        when(badgeRepository.findAllByOrderByCodeAsc()).thenReturn(List.of(nightOwl));
        when(userBadgeRepository.findUnlockedBadgeIdsByUserId(user.getId())).thenReturn(Set.of());
        when(userRepository.findById(user.getId())).thenReturn(Optional.of(user));

        List<BadgeEntity> unlocked = service.evaluateAndUnlockBadges(user.getId());

        assertTrue(unlocked.isEmpty());
        verify(userBadgeRepository, never()).save(any(UserBadgeEntity.class));
    }

    @Test
    void evaluateAndUnlockBadges_isIdempotentWhenAlreadyUnlocked() {
        AchievementServiceImpl service = new AchievementServiceImpl(
                badgeRepository, userBadgeRepository, studySessionRepository,
                gamificationProfileRepository, userRepository, DAY_VN_CLOCK);

        BadgeEntity firstStep = badge("FIRST_STEP", "COMPLETED_SESSIONS", 1);

        when(badgeRepository.findAllByOrderByCodeAsc()).thenReturn(List.of(firstStep));
        when(userBadgeRepository.findUnlockedBadgeIdsByUserId(user.getId()))
                .thenReturn(Set.of(firstStep.getId()));

        List<BadgeEntity> unlocked = service.evaluateAndUnlockBadges(user.getId());

        assertTrue(unlocked.isEmpty());
        verify(userBadgeRepository, never()).save(any(UserBadgeEntity.class));
        verify(studySessionRepository, never()).countByUserIdAndStatus(any(), any());
    }

    @Test
    void getAllBadgesAndGetMyBadgesReturnExpectedResponses() {
        AchievementServiceImpl service = new AchievementServiceImpl(
                badgeRepository, userBadgeRepository, studySessionRepository,
                gamificationProfileRepository, userRepository, DAY_VN_CLOCK);

        BadgeEntity firstStep = badge("FIRST_STEP", "COMPLETED_SESSIONS", 1);
        UserBadgeEntity userBadge = new UserBadgeEntity();
        userBadge.setId(UUID.randomUUID());
        userBadge.setUser(user);
        userBadge.setBadge(firstStep);
        userBadge.setUnlockedAt(Instant.parse("2026-10-26T08:00:00Z"));

        when(badgeRepository.findAllByOrderByCodeAsc()).thenReturn(List.of(firstStep));
        when(userRepository.findById(user.getId())).thenReturn(Optional.of(user));
        when(userBadgeRepository.findByUserIdWithBadge(user.getId())).thenReturn(List.of(userBadge));

        BadgeListResponse catalog = service.getAllBadges();
        assertEquals(1, catalog.getBadges().size());
        assertEquals("FIRST_STEP", catalog.getBadges().get(0).getCode());

        UserBadgeListResponse mine = service.getMyBadges(user.getId());
        assertEquals(1, mine.getBadges().size());
        assertEquals("FIRST_STEP", mine.getBadges().get(0).getCode());
    }

    @Test
    void getMyBadges_missingUserThrowsUnauthorized() {
        AchievementServiceImpl service = new AchievementServiceImpl(
                badgeRepository, userBadgeRepository, studySessionRepository,
                gamificationProfileRepository, userRepository, DAY_VN_CLOCK);

        when(userRepository.findById(user.getId())).thenReturn(Optional.empty());

        ResponseStatusException ex = assertThrows(ResponseStatusException.class, () ->
                service.getMyBadges(user.getId()));
        assertEquals(HttpStatus.UNAUTHORIZED, ex.getStatusCode());
    }

    private BadgeEntity badge(String code, String conditionType, int conditionValue) {
        BadgeEntity badge = new BadgeEntity();
        badge.setId(UUID.randomUUID());
        badge.setCode(code);
        badge.setName(code);
        badge.setDescription("Desc " + code);
        badge.setIconKey("icon");
        badge.setConditionType(conditionType);
        badge.setConditionValue(conditionValue);
        return badge;
    }
}
