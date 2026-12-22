package com.lofi.studyroombackend.service;

import com.lofi.studyroombackend.dto.request.UpdateDailyGoalRequest;
import com.lofi.studyroombackend.dto.response.DailyGoalResponse;
import com.lofi.studyroombackend.dto.response.GamificationProfileResponse;
import com.lofi.studyroombackend.entity.GamificationProfileEntity;
import com.lofi.studyroombackend.entity.UserEntity;
import com.lofi.studyroombackend.entity.enums.StudySessionStatus;
import com.lofi.studyroombackend.repository.GamificationProfileRepository;
import com.lofi.studyroombackend.repository.StudySessionRepository;
import com.lofi.studyroombackend.repository.UserRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.Optional;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class GamificationServiceTest {

    // Cố định ngày hiện tại: 2026-10-26 08:00 UTC (15:00 giờ VN).
    private static final Clock FIXED_CLOCK = Clock.fixed(Instant.parse("2026-10-26T08:00:00Z"), ZoneOffset.UTC);

    @Mock
    private GamificationProfileRepository gamificationProfileRepository;

    @Mock
    private StudySessionRepository studySessionRepository;

    @Mock
    private UserRepository userRepository;

    private GamificationServiceImpl service;
    private UserEntity user;

    @BeforeEach
    void setUp() {
        service = new GamificationServiceImpl(
                gamificationProfileRepository, studySessionRepository, userRepository, FIXED_CLOCK);
        user = new UserEntity();
        user.setId(UUID.randomUUID());
        user.setEmail("tien@example.test");
    }

    @Test
    void calculator_computesLevelThresholdsAndTitles() {
        assertEquals(1, GamificationCalculator.calculateLevel(0));
        assertEquals("Newbie", GamificationCalculator.levelTitle(1));
        assertEquals(100, GamificationCalculator.nextLevelXp(1));

        assertEquals(1, GamificationCalculator.calculateLevel(99));
        assertEquals(2, GamificationCalculator.calculateLevel(100));
        assertEquals("Scholar", GamificationCalculator.levelTitle(2));
        assertEquals(300, GamificationCalculator.xpToNextLevel(100));

        assertEquals(3, GamificationCalculator.calculateLevel(400));
        assertEquals("Focus Pro", GamificationCalculator.levelTitle(3));
        assertEquals(4, GamificationCalculator.calculateLevel(900));
        assertEquals("Master", GamificationCalculator.levelTitle(4));
        assertEquals(5, GamificationCalculator.calculateLevel(1600));
        assertEquals("Legend", GamificationCalculator.levelTitle(5));
    }

    @Test
    void getMyGamification_withoutProfile_returnsDefaults() {
        when(userRepository.findById(user.getId())).thenReturn(Optional.of(user));
        when(gamificationProfileRepository.findByUserId(user.getId())).thenReturn(Optional.empty());
        when(studySessionRepository.sumDurationMinutesInRange(
                eq(user.getId()), eq(StudySessionStatus.COMPLETED), any(Instant.class), any(Instant.class)))
                .thenReturn(0L);

        GamificationProfileResponse response = service.getMyGamification(user.getId(), null);

        assertEquals(0, response.getTotalXp());
        assertEquals(1, response.getLevel());
        assertEquals("Newbie", response.getLevelTitle());
        assertEquals(0, response.getCurrentStreak());
        assertEquals(0, response.getLongestStreak());
        assertNull(response.getLastStudyDate());
        assertEquals(60, response.getDailyGoalMinutes());
        assertEquals(0, response.getTodayStudyMinutes());
        assertFalse(response.isDailyGoalReached());
    }

    @Test
    void getMyGamification_brokenStreakShowsZeroWhileKeepingLongestStreak() {
        GamificationProfileEntity profile = new GamificationProfileEntity();
        profile.setUser(user);
        profile.setTotalXp(150);
        profile.setCurrentStreak(5);
        profile.setLongestStreak(9);
        profile.setLastStudyDate(LocalDate.of(2026, 10, 24)); // Cách 2 ngày so với 26/10 -> đứt chuỗi
        profile.setDailyGoalMinutes(60);

        when(userRepository.findById(user.getId())).thenReturn(Optional.of(user));
        when(gamificationProfileRepository.findByUserId(user.getId())).thenReturn(Optional.of(profile));
        when(studySessionRepository.sumDurationMinutesInRange(
                eq(user.getId()), eq(StudySessionStatus.COMPLETED), any(Instant.class), any(Instant.class)))
                .thenReturn(70L);

        GamificationProfileResponse response = service.getMyGamification(user.getId(), "Asia/Ho_Chi_Minh");

        assertEquals(2, response.getLevel());
        assertEquals(0, response.getCurrentStreak());
        assertEquals(9, response.getLongestStreak());
        assertEquals(70, response.getTodayStudyMinutes());
        assertTrue(response.isDailyGoalReached());
    }

    @Test
    void recordCompletedSession_firstSessionCreatesProfileAndStartsStreak() {
        when(gamificationProfileRepository.findByUserId(user.getId())).thenReturn(Optional.empty());
        when(userRepository.findById(user.getId())).thenReturn(Optional.of(user));
        when(studySessionRepository.sumDurationMinutesInRange(
                eq(user.getId()), eq(StudySessionStatus.COMPLETED), any(Instant.class), any(Instant.class)))
                .thenReturn(25L);

        int earnedCoins = service.recordCompletedSession(user.getId(), 25, 25);

        ArgumentCaptor<GamificationProfileEntity> captor = ArgumentCaptor.forClass(GamificationProfileEntity.class);
        verify(gamificationProfileRepository).save(captor.capture());
        GamificationProfileEntity saved = captor.getValue();
        assertEquals(25, saved.getTotalXp());
        assertEquals(300, earnedCoins); // 25*10 + 50 pomodoro bonus
        assertEquals(300, saved.getFocusCoins());
        assertEquals(1, saved.getCurrentStreak());
        assertEquals(1, saved.getLongestStreak());
        assertEquals(LocalDate.of(2026, 10, 26), saved.getLastStudyDate());
    }

    @Test
    void recordCompletedSession_consecutiveDayIncrementsStreakAndAwardsDailyGoalBonusOnce() {
        GamificationProfileEntity profile = new GamificationProfileEntity();
        profile.setUser(user);
        profile.setTotalXp(100);
        profile.setCurrentStreak(3);
        profile.setLongestStreak(3);
        profile.setLastStudyDate(LocalDate.of(2026, 10, 25)); // Hôm qua
        profile.setDailyGoalMinutes(60);

        when(gamificationProfileRepository.findByUserId(user.getId())).thenReturn(Optional.of(profile));
        // Phiên 1 hôm nay: 35p (tổng 35p < 60p -> chưa thưởng bonus, nhưng streak tăng lên 4)
        when(studySessionRepository.sumDurationMinutesInRange(
                eq(user.getId()), eq(StudySessionStatus.COMPLETED), any(Instant.class), any(Instant.class)))
                .thenReturn(35L);

        int coins1 = service.recordCompletedSession(user.getId(), 35, 35);
        assertEquals(135, profile.getTotalXp());
        assertEquals(470, coins1); // 35*10 + 20% streak (70) + 50 pomodoro bonus
        assertEquals(470, profile.getFocusCoins());
        assertEquals(4, profile.getCurrentStreak());
        assertEquals(4, profile.getLongestStreak());
        assertEquals(LocalDate.of(2026, 10, 26), profile.getLastStudyDate());

        // Phiên 2 cùng ngày: +30p -> tổng 65p (vừa vượt mốc 60p -> cộng 30 + 20 bonus, streak giữ nguyên 4)
        when(studySessionRepository.sumDurationMinutesInRange(
                eq(user.getId()), eq(StudySessionStatus.COMPLETED), any(Instant.class), any(Instant.class)))
                .thenReturn(65L);

        int coins2 = service.recordCompletedSession(user.getId(), 30, 30);
        assertEquals(185, profile.getTotalXp());
        assertEquals(610, coins2); // 30*10 + 20% streak (60) + 50 pomodoro + 200 daily goal bonus
        assertEquals(1080, profile.getFocusCoins());
        assertEquals(4, profile.getCurrentStreak());

        // Phiên 3 cùng ngày: +25p -> tổng 90p (trước đó đã >= 60p -> KHÔNG thưởng bonus lần 2)
        when(studySessionRepository.sumDurationMinutesInRange(
                eq(user.getId()), eq(StudySessionStatus.COMPLETED), any(Instant.class), any(Instant.class)))
                .thenReturn(90L);

        int coins3 = service.recordCompletedSession(user.getId(), 25, 25);
        assertEquals(210, profile.getTotalXp());
        assertEquals(350, coins3); // 25*10 + 20% streak (50) + 50 pomodoro
        assertEquals(1430, profile.getFocusCoins());
        assertEquals(4, profile.getCurrentStreak());
    }

    @Test
    void recordCompletedSession_deepFocusWithSevenDayStreakAwardsMaxBonuses() {
        GamificationProfileEntity profile = new GamificationProfileEntity();
        profile.setUser(user);
        profile.setTotalXp(500);
        profile.setFocusCoins(1000);
        profile.setCurrentStreak(6);
        profile.setLongestStreak(6);
        profile.setLastStudyDate(LocalDate.of(2026, 10, 25)); // Hôm qua -> tăng lên streak 7
        profile.setDailyGoalMinutes(60);

        when(gamificationProfileRepository.findByUserId(user.getId())).thenReturn(Optional.of(profile));
        when(studySessionRepository.sumDurationMinutesInRange(
                eq(user.getId()), eq(StudySessionStatus.COMPLETED), any(Instant.class), any(Instant.class)))
                .thenReturn(50L);

        int earnedCoins = service.recordCompletedSession(user.getId(), 50, 50);

        assertEquals(7, profile.getCurrentStreak());
        assertEquals(7, profile.getLongestStreak());
        assertEquals(850, earnedCoins); // 50*10 + 40% streak (200) + 150 deep focus bonus
        assertEquals(1850, profile.getFocusCoins());
    }

    @Test
    void recordCompletedSession_afterGapResetsStreakToOneButPreservesLongest() {
        GamificationProfileEntity profile = new GamificationProfileEntity();
        profile.setUser(user);
        profile.setTotalXp(200);
        profile.setCurrentStreak(6);
        profile.setLongestStreak(10);
        profile.setLastStudyDate(LocalDate.of(2026, 10, 23)); // Nghỉ 2 ngày
        profile.setDailyGoalMinutes(60);

        when(gamificationProfileRepository.findByUserId(user.getId())).thenReturn(Optional.of(profile));
        when(studySessionRepository.sumDurationMinutesInRange(
                eq(user.getId()), eq(StudySessionStatus.COMPLETED), any(Instant.class), any(Instant.class)))
                .thenReturn(25L);

        service.recordCompletedSession(user.getId(), 25, 25);

        assertEquals(1, profile.getCurrentStreak());
        assertEquals(10, profile.getLongestStreak());
        assertEquals(LocalDate.of(2026, 10, 26), profile.getLastStudyDate());
    }

    @Test
    void updateDailyGoal_savesNewGoalMinutes() {
        GamificationProfileEntity profile = new GamificationProfileEntity();
        profile.setUser(user);
        when(gamificationProfileRepository.findByUserId(user.getId())).thenReturn(Optional.of(profile));

        DailyGoalResponse response = service.updateDailyGoal(user.getId(), new UpdateDailyGoalRequest(90));

        assertEquals(90, response.getDailyGoalMinutes());
        assertEquals(90, profile.getDailyGoalMinutes());
        verify(gamificationProfileRepository).save(profile);
    }

    @Test
    void getMyGamification_invalidTimezoneThrowsBadRequest() {
        when(userRepository.findById(user.getId())).thenReturn(Optional.of(user));

        ResponseStatusException ex = assertThrows(ResponseStatusException.class, () ->
                service.getMyGamification(user.getId(), "Invalid/Zone"));
        assertEquals(HttpStatus.BAD_REQUEST, ex.getStatusCode());
    }
}
