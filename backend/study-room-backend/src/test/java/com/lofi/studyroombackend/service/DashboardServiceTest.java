package com.lofi.studyroombackend.service;

import com.lofi.studyroombackend.dto.response.DailyStudyStatResponse;
import com.lofi.studyroombackend.dto.response.DashboardHeatmapResponse;
import com.lofi.studyroombackend.dto.response.DashboardSummaryResponse;
import com.lofi.studyroombackend.dto.response.FavoriteRoomStatResponse;
import com.lofi.studyroombackend.dto.response.GamificationProfileResponse;
import com.lofi.studyroombackend.dto.response.PeakHourStatResponse;
import com.lofi.studyroombackend.dto.response.StudyAnalyticsResponse;
import com.lofi.studyroombackend.dto.response.StudySessionHistoryResponse;
import com.lofi.studyroombackend.dto.response.WeeklyLeaderboardResponse;
import com.lofi.studyroombackend.entity.GamificationProfileEntity;
import com.lofi.studyroombackend.entity.UserEntity;
import com.lofi.studyroombackend.entity.enums.StudySessionStatus;
import com.lofi.studyroombackend.repository.GamificationProfileRepository;
import com.lofi.studyroombackend.repository.StudySessionRepository;
import com.lofi.studyroombackend.repository.UserBadgeRepository;
import com.lofi.studyroombackend.repository.WeeklyLeaderboardRow;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.List;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyCollection;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class DashboardServiceTest {

    // Cố định Thứ Tư 2026-10-28 08:00 UTC (15:00 giờ VN -> tuần 26/10 - 01/11).
    private static final Clock FIXED_CLOCK = Clock.fixed(Instant.parse("2026-10-28T08:00:00Z"), ZoneOffset.UTC);

    @Mock
    private StudyAnalyticsService studyAnalyticsService;

    @Mock
    private GamificationService gamificationService;

    @Mock
    private StudySessionRepository studySessionRepository;

    @Mock
    private GamificationProfileRepository gamificationProfileRepository;

    @Mock
    private UserBadgeRepository userBadgeRepository;

    private DashboardServiceImpl service;

    @BeforeEach
    void setUp() {
        service = new DashboardServiceImpl(
                studyAnalyticsService,
                gamificationService,
                studySessionRepository,
                gamificationProfileRepository,
                userBadgeRepository,
                FIXED_CLOCK
        );
    }

    @Test
    void getSummary_combinesGamificationWeeklyMinutesBadgesAndInsights() {
        UUID userId = UUID.randomUUID();
        UUID roomId = UUID.randomUUID();

        GamificationProfileResponse gamification = new GamificationProfileResponse(
                420, 4, 7, LocalDate.of(2026, 10, 28), 60, 75);
        FavoriteRoomStatResponse favRoom = new FavoriteRoomStatResponse(roomId, "Cozy Café", "Café", 200, 8);
        PeakHourStatResponse peakHour = new PeakHourStatResponse(21, 150, 6);

        when(gamificationService.getMyGamification(userId, "Asia/Ho_Chi_Minh")).thenReturn(gamification);
        when(studySessionRepository.sumDurationMinutesInRange(
                eq(userId), eq(StudySessionStatus.COMPLETED), any(Instant.class), any(Instant.class)))
                .thenReturn(450L);
        when(studySessionRepository.sumDurationMinutes(userId, StudySessionStatus.COMPLETED)).thenReturn(900L);
        when(studySessionRepository.countByUserIdAndStatus(userId, StudySessionStatus.COMPLETED)).thenReturn(36L);
        when(userBadgeRepository.countByUserId(userId)).thenReturn(3L);
        when(studyAnalyticsService.getAnalytics(
                userId, LocalDate.of(2026, 9, 29), LocalDate.of(2026, 10, 28), "Asia/Ho_Chi_Minh"))
                .thenReturn(new StudyAnalyticsResponse(
                        LocalDate.of(2026, 9, 29), LocalDate.of(2026, 10, 28), "Asia/Ho_Chi_Minh",
                        450, 18, 450, List.of(), List.of(), favRoom, peakHour));

        DashboardSummaryResponse summary = service.getSummary(userId, null);

        assertEquals(75, summary.getTodayMinutes());
        assertEquals(450, summary.getWeekMinutes());
        assertEquals(900, summary.getTotalMinutes());
        assertEquals(36, summary.getTotalCompletedSessions());
        assertEquals(3, summary.getLevel());
        assertEquals("Focus Pro", summary.getLevelTitle());
        assertEquals(420, summary.getWeeklyGoalMinutes()); // 60 * 7
        assertTrue(summary.isDailyGoalReached());
        assertTrue(summary.isWeeklyGoalReached());
        assertEquals(3, summary.getBadgesCount());
        assertEquals("Cozy Café", summary.getFavoriteRoom().getRoomName());
        assertEquals(21, summary.getPeakHour().getHour());
    }

    @Test
    void getHeatmap_mapsAllIntensityBucketsAndActiveDays() {
        UUID userId = UUID.randomUUID();
        List<DailyStudyStatResponse> daily = List.of(
                new DailyStudyStatResponse(LocalDate.of(2026, 10, 22), 0, 0, 0),
                new DailyStudyStatResponse(LocalDate.of(2026, 10, 23), 15, 1, 15),
                new DailyStudyStatResponse(LocalDate.of(2026, 10, 24), 45, 2, 45),
                new DailyStudyStatResponse(LocalDate.of(2026, 10, 25), 90, 3, 90),
                new DailyStudyStatResponse(LocalDate.of(2026, 10, 26), 150, 5, 150),
                new DailyStudyStatResponse(LocalDate.of(2026, 10, 27), 0, 0, 0),
                new DailyStudyStatResponse(LocalDate.of(2026, 10, 28), 25, 1, 25)
        );

        when(studyAnalyticsService.getAnalytics(
                userId, LocalDate.of(2026, 10, 22), LocalDate.of(2026, 10, 28), "Asia/Ho_Chi_Minh"))
                .thenReturn(new StudyAnalyticsResponse(
                        LocalDate.of(2026, 10, 22), LocalDate.of(2026, 10, 28), "Asia/Ho_Chi_Minh",
                        325, 12, 325, daily, List.of(), null, null));

        DashboardHeatmapResponse heatmap = service.getHeatmap(userId, 7, "Asia/Ho_Chi_Minh");

        assertEquals(325, heatmap.getTotalMinutes());
        assertEquals(5, heatmap.getActiveDays());
        assertEquals(0, heatmap.getDays().get(0).getIntensity());
        assertEquals(1, heatmap.getDays().get(1).getIntensity());
        assertEquals(2, heatmap.getDays().get(2).getIntensity());
        assertEquals(3, heatmap.getDays().get(3).getIntensity());
        assertEquals(4, heatmap.getDays().get(4).getIntensity());
        assertEquals(0, heatmap.getDays().get(5).getIntensity());
        assertEquals(2, heatmap.getDays().get(6).getIntensity());
    }

    @Test
    void getWeeklyLeaderboard_respectsLimitAndIncludesCurrentUserEntryOutsideTop() {
        UUID topUserId = UUID.randomUUID();
        UUID currentUserId = UUID.randomUUID();

        WeeklyLeaderboardRow row1 = row(topUserId, "Phong", "avatar-1", 300, 12);
        WeeklyLeaderboardRow row2 = row(currentUserId, "Tiên", "avatar-2", 180, 7);

        GamificationProfileEntity topProfile = profile(topUserId, 950, 5, LocalDate.of(2026, 10, 28));
        // Current user có lastStudyDate cách 3 ngày -> effectiveStreak = 0
        GamificationProfileEntity currentProfile = profile(currentUserId, 120, 4, LocalDate.of(2026, 10, 25));

        when(studySessionRepository.findWeeklyLeaderboard(
                eq(StudySessionStatus.COMPLETED), any(Instant.class), any(Instant.class)))
                .thenReturn(List.of(row1, row2));
        when(gamificationProfileRepository.findByUserIdIn(anyCollection()))
                .thenReturn(List.of(topProfile, currentProfile));

        WeeklyLeaderboardResponse response = service.getWeeklyLeaderboard(currentUserId, 1, "Asia/Ho_Chi_Minh");

        assertEquals(LocalDate.of(2026, 10, 26), response.getWeekStart());
        assertEquals(LocalDate.of(2026, 11, 1), response.getWeekEnd());
        assertEquals(1, response.getEntries().size());
        assertEquals(1, response.getEntries().get(0).getRank());
        assertEquals("Phong", response.getEntries().get(0).getDisplayName());
        assertEquals(4, response.getEntries().get(0).getLevel());
        assertEquals(5, response.getEntries().get(0).getCurrentStreak());
        assertFalse(response.getEntries().get(0).isCurrentUser());

        assertNotNull(response.getCurrentUserEntry());
        assertEquals(2, response.getCurrentUserEntry().getRank());
        assertEquals("Tiên", response.getCurrentUserEntry().getDisplayName());
        assertEquals(2, response.getCurrentUserEntry().getLevel());
        assertEquals(0, response.getCurrentUserEntry().getCurrentStreak());
        assertTrue(response.getCurrentUserEntry().isCurrentUser());
    }

    @Test
    void getStudyTimeAndRecentSessions_delegateCleanly() {
        UUID userId = UUID.randomUUID();
        when(studyAnalyticsService.getAnalytics(
                userId, LocalDate.of(2026, 10, 22), LocalDate.of(2026, 10, 28), "UTC"))
                .thenReturn(new StudyAnalyticsResponse(
                        LocalDate.of(2026, 10, 22), LocalDate.of(2026, 10, 28), "UTC",
                        0, 0, 0, List.of(), List.of(), null, null));
        when(studyAnalyticsService.getHistory(userId, null, null, null, null, "UTC", 0, 5))
                .thenReturn(new StudySessionHistoryResponse(List.of(), 0, 5, 0, 0));

        service.getStudyTime(userId, 7, "UTC");
        service.getRecentSessions(userId, 5, "UTC");

        verify(studyAnalyticsService).getAnalytics(
                userId, LocalDate.of(2026, 10, 22), LocalDate.of(2026, 10, 28), "UTC");
        verify(studyAnalyticsService).getHistory(userId, null, null, null, null, "UTC", 0, 5);
    }

    @Test
    void invalidParams_throwBadRequest() {
        UUID userId = UUID.randomUUID();

        assertEquals(HttpStatus.BAD_REQUEST,
                assertThrows(ResponseStatusException.class, () -> service.getStudyTime(userId, 0, null)).getStatusCode());
        assertEquals(HttpStatus.BAD_REQUEST,
                assertThrows(ResponseStatusException.class, () -> service.getStudyTime(userId, 91, null)).getStatusCode());
        assertEquals(HttpStatus.BAD_REQUEST,
                assertThrows(ResponseStatusException.class, () -> service.getHeatmap(userId, 6, null)).getStatusCode());
        assertEquals(HttpStatus.BAD_REQUEST,
                assertThrows(ResponseStatusException.class, () -> service.getHeatmap(userId, 366, null)).getStatusCode());
        assertEquals(HttpStatus.BAD_REQUEST,
                assertThrows(ResponseStatusException.class, () -> service.getRecentSessions(userId, 0, null)).getStatusCode());
        assertEquals(HttpStatus.BAD_REQUEST,
                assertThrows(ResponseStatusException.class, () -> service.getWeeklyLeaderboard(userId, 51, null)).getStatusCode());
        assertEquals(HttpStatus.BAD_REQUEST,
                assertThrows(ResponseStatusException.class, () -> service.getWeeklyLeaderboard(userId, 10, "Bad/Tz")).getStatusCode());
    }

    private WeeklyLeaderboardRow row(UUID userId, String displayName, String avatarKey, long minutes, long sessions) {
        return new WeeklyLeaderboardRow() {
            @Override public UUID getUserId() { return userId; }
            @Override public String getDisplayName() { return displayName; }
            @Override public String getAvatarKey() { return avatarKey; }
            @Override public long getTotalMinutes() { return minutes; }
            @Override public long getCompletedSessions() { return sessions; }
        };
    }

    private GamificationProfileEntity profile(UUID userId, int xp, int streak, LocalDate lastStudyDate) {
        UserEntity user = new UserEntity();
        user.setId(userId);
        GamificationProfileEntity profile = new GamificationProfileEntity();
        profile.setUser(user);
        profile.setTotalXp(xp);
        profile.setCurrentStreak(streak);
        profile.setLongestStreak(streak);
        profile.setLastStudyDate(lastStudyDate);
        return profile;
    }
}
