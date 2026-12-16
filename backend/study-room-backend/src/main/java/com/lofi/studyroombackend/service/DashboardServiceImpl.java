package com.lofi.studyroombackend.service;

import com.lofi.studyroombackend.dto.response.DailyStudyStatResponse;
import com.lofi.studyroombackend.dto.response.DashboardHeatmapResponse;
import com.lofi.studyroombackend.dto.response.DashboardSummaryResponse;
import com.lofi.studyroombackend.dto.response.GamificationProfileResponse;
import com.lofi.studyroombackend.dto.response.HeatmapDayResponse;
import com.lofi.studyroombackend.dto.response.LeaderboardEntryResponse;
import com.lofi.studyroombackend.dto.response.StudyAnalyticsResponse;
import com.lofi.studyroombackend.dto.response.StudySessionHistoryResponse;
import com.lofi.studyroombackend.dto.response.WeeklyLeaderboardResponse;
import com.lofi.studyroombackend.entity.GamificationProfileEntity;
import com.lofi.studyroombackend.entity.enums.StudySessionStatus;
import com.lofi.studyroombackend.repository.GamificationProfileRepository;
import com.lofi.studyroombackend.repository.StudySessionRepository;
import com.lofi.studyroombackend.repository.UserBadgeRepository;
import com.lofi.studyroombackend.repository.WeeklyLeaderboardRow;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.time.Clock;
import java.time.DateTimeException;
import java.time.DayOfWeek;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

@Service
public class DashboardServiceImpl implements DashboardService {

    static final String DEFAULT_TIMEZONE = "Asia/Ho_Chi_Minh";
    static final int SUMMARY_INSIGHT_DAYS = 30;
    static final int MAX_STUDY_TIME_DAYS = 90;
    static final int MIN_HEATMAP_DAYS = 7;
    static final int MAX_HEATMAP_DAYS = 365;
    static final int MAX_RECENT_LIMIT = 20;
    static final int MAX_LEADERBOARD_LIMIT = 50;

    private final StudyAnalyticsService studyAnalyticsService;
    private final GamificationService gamificationService;
    private final StudySessionRepository studySessionRepository;
    private final GamificationProfileRepository gamificationProfileRepository;
    private final UserBadgeRepository userBadgeRepository;
    private final Clock clock;

    @Autowired
    public DashboardServiceImpl(StudyAnalyticsService studyAnalyticsService,
                                GamificationService gamificationService,
                                StudySessionRepository studySessionRepository,
                                GamificationProfileRepository gamificationProfileRepository,
                                UserBadgeRepository userBadgeRepository) {
        this(studyAnalyticsService, gamificationService, studySessionRepository,
                gamificationProfileRepository, userBadgeRepository, Clock.systemUTC());
    }

    // Constructor nhận Clock để unit test cố định ngày/tuần hiện tại.
    DashboardServiceImpl(StudyAnalyticsService studyAnalyticsService,
                         GamificationService gamificationService,
                         StudySessionRepository studySessionRepository,
                         GamificationProfileRepository gamificationProfileRepository,
                         UserBadgeRepository userBadgeRepository,
                         Clock clock) {
        this.studyAnalyticsService = studyAnalyticsService;
        this.gamificationService = gamificationService;
        this.studySessionRepository = studySessionRepository;
        this.gamificationProfileRepository = gamificationProfileRepository;
        this.userBadgeRepository = userBadgeRepository;
        this.clock = clock;
    }

    @Override
    @Transactional(readOnly = true)
    public DashboardSummaryResponse getSummary(UUID currentUserId, String timezone) {
        ZoneId zoneId = resolveZoneId(timezone);
        LocalDate today = LocalDate.now(clock.withZone(zoneId));

        GamificationProfileResponse gamification = gamificationService.getMyGamification(currentUserId, zoneId.getId());

        LocalDate weekStart = today.with(DayOfWeek.MONDAY);
        Instant weekStartInstant = weekStart.atStartOfDay(zoneId).toInstant();
        Instant tomorrowStartInstant = today.plusDays(1).atStartOfDay(zoneId).toInstant();

        long weekMinutes = studySessionRepository.sumDurationMinutesInRange(
                currentUserId, StudySessionStatus.COMPLETED, weekStartInstant, tomorrowStartInstant);
        long totalMinutes = studySessionRepository.sumDurationMinutes(currentUserId, StudySessionStatus.COMPLETED);
        long totalCompletedSessions = studySessionRepository.countByUserIdAndStatus(
                currentUserId, StudySessionStatus.COMPLETED);
        long badgesCount = userBadgeRepository.countByUserId(currentUserId);

        StudyAnalyticsResponse recentInsights = studyAnalyticsService.getAnalytics(
                currentUserId,
                today.minusDays(SUMMARY_INSIGHT_DAYS - 1L),
                today,
                zoneId.getId()
        );

        return new DashboardSummaryResponse(
                zoneId.getId(),
                gamification.getTodayStudyMinutes(),
                weekMinutes,
                totalMinutes,
                totalCompletedSessions,
                gamification,
                badgesCount,
                recentInsights.getFavoriteRoom(),
                recentInsights.getPeakHour()
        );
    }

    @Override
    @Transactional(readOnly = true)
    public StudyAnalyticsResponse getStudyTime(UUID currentUserId, int days, String timezone) {
        if (days < 1 || days > MAX_STUDY_TIME_DAYS) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "Tham số 'days' phải nằm trong khoảng 1 đến " + MAX_STUDY_TIME_DAYS);
        }
        ZoneId zoneId = resolveZoneId(timezone);
        LocalDate today = LocalDate.now(clock.withZone(zoneId));
        return studyAnalyticsService.getAnalytics(
                currentUserId,
                today.minusDays(days - 1L),
                today,
                zoneId.getId()
        );
    }

    @Override
    @Transactional(readOnly = true)
    public DashboardHeatmapResponse getHeatmap(UUID currentUserId, int days, String timezone) {
        if (days < MIN_HEATMAP_DAYS || days > MAX_HEATMAP_DAYS) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "Tham số 'days' phải nằm trong khoảng " + MIN_HEATMAP_DAYS + " đến " + MAX_HEATMAP_DAYS);
        }
        ZoneId zoneId = resolveZoneId(timezone);
        LocalDate today = LocalDate.now(clock.withZone(zoneId));
        LocalDate from = today.minusDays(days - 1L);

        StudyAnalyticsResponse analytics = studyAnalyticsService.getAnalytics(
                currentUserId, from, today, zoneId.getId());

        List<HeatmapDayResponse> heatmapDays = new ArrayList<>(analytics.getDaily().size());
        long activeDays = 0;
        for (DailyStudyStatResponse day : analytics.getDaily()) {
            long minutes = day.getTotalMinutes();
            if (minutes > 0) {
                activeDays++;
            }
            heatmapDays.add(new HeatmapDayResponse(
                    day.getDate(),
                    minutes,
                    day.getCompletedSessions(),
                    computeIntensity(minutes)
            ));
        }

        return new DashboardHeatmapResponse(
                analytics.getFrom(),
                analytics.getTo(),
                analytics.getTimezone(),
                analytics.getTotalMinutes(),
                activeDays,
                heatmapDays
        );
    }

    @Override
    @Transactional(readOnly = true)
    public StudySessionHistoryResponse getRecentSessions(UUID currentUserId, int limit, String timezone) {
        if (limit < 1 || limit > MAX_RECENT_LIMIT) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "Tham số 'limit' phải nằm trong khoảng 1 đến " + MAX_RECENT_LIMIT);
        }
        ZoneId zoneId = resolveZoneId(timezone);
        return studyAnalyticsService.getHistory(
                currentUserId, null, null, null, null, zoneId.getId(), 0, limit);
    }

    @Override
    @Transactional(readOnly = true)
    public WeeklyLeaderboardResponse getWeeklyLeaderboard(UUID currentUserId, int limit, String timezone) {
        if (limit < 1 || limit > MAX_LEADERBOARD_LIMIT) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "Tham số 'limit' phải nằm trong khoảng 1 đến " + MAX_LEADERBOARD_LIMIT);
        }
        ZoneId zoneId = resolveZoneId(timezone);
        LocalDate today = LocalDate.now(clock.withZone(zoneId));
        LocalDate weekStart = today.with(DayOfWeek.MONDAY);
        LocalDate weekEnd = weekStart.plusDays(6);

        Instant weekStartInstant = weekStart.atStartOfDay(zoneId).toInstant();
        Instant nextWeekStartInstant = weekStart.plusDays(7).atStartOfDay(zoneId).toInstant();

        List<WeeklyLeaderboardRow> rows = studySessionRepository.findWeeklyLeaderboard(
                StudySessionStatus.COMPLETED, weekStartInstant, nextWeekStartInstant);

        int topCount = Math.min(limit, rows.size());
        Set<UUID> neededUserIds = new HashSet<>();
        for (int i = 0; i < topCount; i++) {
            neededUserIds.add(rows.get(i).getUserId());
        }

        int currentUserIndex = -1;
        for (int i = 0; i < rows.size(); i++) {
            if (rows.get(i).getUserId().equals(currentUserId)) {
                currentUserIndex = i;
                neededUserIds.add(currentUserId);
                break;
            }
        }

        Map<UUID, GamificationProfileEntity> profilesByUserId = new HashMap<>();
        if (!neededUserIds.isEmpty()) {
            for (GamificationProfileEntity profile : gamificationProfileRepository.findByUserIdIn(neededUserIds)) {
                profilesByUserId.put(profile.getUser().getId(), profile);
            }
        }

        List<LeaderboardEntryResponse> entries = new ArrayList<>(topCount);
        for (int i = 0; i < topCount; i++) {
            entries.add(toEntry(i + 1, rows.get(i), profilesByUserId.get(rows.get(i).getUserId()), currentUserId, today));
        }

        LeaderboardEntryResponse currentUserEntry = currentUserIndex >= 0
                ? toEntry(currentUserIndex + 1, rows.get(currentUserIndex),
                profilesByUserId.get(currentUserId), currentUserId, today)
                : null;

        return new WeeklyLeaderboardResponse(weekStart, weekEnd, zoneId.getId(), entries, currentUserEntry);
    }

    private LeaderboardEntryResponse toEntry(int rank,
                                             WeeklyLeaderboardRow row,
                                             GamificationProfileEntity profile,
                                             UUID currentUserId,
                                             LocalDate today) {
        int totalXp = profile != null ? profile.getTotalXp() : 0;
        int level = GamificationCalculator.calculateLevel(totalXp);
        int effectiveStreak = 0;
        if (profile != null && profile.getLastStudyDate() != null
                && !profile.getLastStudyDate().isBefore(today.minusDays(1))) {
            effectiveStreak = profile.getCurrentStreak();
        }
        return new LeaderboardEntryResponse(
                rank,
                row.getUserId(),
                row.getDisplayName(),
                row.getAvatarKey(),
                row.getTotalMinutes(),
                row.getCompletedSessions(),
                level,
                GamificationCalculator.levelTitle(level),
                effectiveStreak,
                row.getUserId().equals(currentUserId)
        );
    }

    // Ngưỡng màu heatmap 0..4 (0: nghỉ, 1: <25p, 2: 25-59p, 3: 60-119p, 4: >=120p).
    static int computeIntensity(long minutes) {
        if (minutes <= 0) return 0;
        if (minutes < 25) return 1;
        if (minutes < 60) return 2;
        if (minutes < 120) return 3;
        return 4;
    }

    private ZoneId resolveZoneId(String timezone) {
        if (timezone == null || timezone.isBlank()) {
            return ZoneId.of(DEFAULT_TIMEZONE);
        }
        try {
            return ZoneId.of(timezone.trim());
        } catch (DateTimeException ex) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Múi giờ '" + timezone + "' không hợp lệ");
        }
    }
}
