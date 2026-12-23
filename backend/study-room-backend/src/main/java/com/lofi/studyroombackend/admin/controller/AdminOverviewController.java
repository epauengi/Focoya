package com.lofi.studyroombackend.admin.controller;

import com.lofi.studyroombackend.entity.enums.RoomVisibility;
import com.lofi.studyroombackend.entity.enums.StudySessionStatus;
import com.lofi.studyroombackend.entity.enums.UserStatus;
import com.lofi.studyroombackend.game.CaroGameService;
import com.lofi.studyroombackend.game.engine.GameSessionService;
import com.lofi.studyroombackend.realtime.PresenceRegistry;
import com.lofi.studyroombackend.repository.RoomRepository;
import com.lofi.studyroombackend.repository.StudySessionRepository;
import com.lofi.studyroombackend.repository.UserRepository;
import com.lofi.studyroombackend.repository.WishRepository;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/admin/overview")
@PreAuthorize("hasRole('ADMIN')")
public class AdminOverviewController {

    private static final ZoneId VN_ZONE = ZoneId.of("Asia/Ho_Chi_Minh");

    public record DailyPoint(LocalDate date, long newUsers, long studyMinutes, long completedSessions) {}

    public record LiveMetrics(
            int onlineStudyUsers,
            int activeStudyRoomsWithMembers,
            int liveGameRooms,
            int liveCaroRooms,
            int liveGameParticipants
    ) {}

    public record AlertsSummary(
            long rejectedWishesCount,
            long flaggedSessionsLast7Days,
            long suspendedUsersCount
    ) {}

    public record OverviewResponse(
            int days,
            long totalUsers,
            long newUsersInRange,
            long suspendedUsers,
            long totalFocusMinutes,
            long completedSessions,
            long cancelledSessions,
            long activePublicRooms,
            long activePrivateRooms,
            long visibleWishes,
            long rejectedWishes,
            LiveMetrics live,
            AlertsSummary alerts,
            List<DailyPoint> dailySeries
    ) {}

    private final UserRepository userRepository;
    private final RoomRepository roomRepository;
    private final StudySessionRepository studySessionRepository;
    private final WishRepository wishRepository;
    private final PresenceRegistry presenceRegistry;
    private final GameSessionService gameSessionService;
    private final CaroGameService caroGameService;

    public AdminOverviewController(UserRepository userRepository,
                                   RoomRepository roomRepository,
                                   StudySessionRepository studySessionRepository,
                                   WishRepository wishRepository,
                                   PresenceRegistry presenceRegistry,
                                   GameSessionService gameSessionService,
                                   CaroGameService caroGameService) {
        this.userRepository = userRepository;
        this.roomRepository = roomRepository;
        this.studySessionRepository = studySessionRepository;
        this.wishRepository = wishRepository;
        this.presenceRegistry = presenceRegistry;
        this.gameSessionService = gameSessionService;
        this.caroGameService = caroGameService;
    }

    @GetMapping
    @Transactional(readOnly = true)
    public OverviewResponse getOverview(@RequestParam(defaultValue = "7") int days) {
        int safeDays = (days == 14 || days == 30) ? days : 7;
        LocalDate today = LocalDate.now(VN_ZONE);
        LocalDate startDate = today.minusDays(safeDays - 1L);
        Instant sinceInstant = startDate.atStartOfDay(VN_ZONE).toInstant();
        Instant sevenDaysAgo = today.minusDays(6).atStartOfDay(VN_ZONE).toInstant();

        long totalUsers = userRepository.count();
        long newUsersInRange = userRepository.countByCreatedAtGreaterThanEqual(sinceInstant);
        long suspendedUsers = userRepository.countByStatus(UserStatus.SUSPENDED);
        long totalFocusMinutes = studySessionRepository.sumAllDurationMinutesByStatus(StudySessionStatus.COMPLETED);
        long completedSessions = studySessionRepository.countByStatus(StudySessionStatus.COMPLETED);
        long cancelledSessions = studySessionRepository.countByStatus(StudySessionStatus.CANCELLED);
        long activePublicRooms = roomRepository.countByVisibilityAndActiveTrue(RoomVisibility.PUBLIC);
        long activePrivateRooms = roomRepository.countByVisibilityAndActiveTrue(RoomVisibility.PRIVATE);
        long visibleWishes = wishRepository.countByIsRejectedFalse();
        long rejectedWishes = wishRepository.countByIsRejectedTrue();
        long flaggedSessions7d = studySessionRepository.countFlaggedSince(
                StudySessionStatus.COMPLETED, 60, sevenDaysAgo);

        // Build daily buckets
        Map<LocalDate, Long> usersByDay = new HashMap<>();
        for (Instant createdAt : userRepository.findCreatedAtSince(sinceInstant)) {
            LocalDate d = createdAt.atZone(VN_ZONE).toLocalDate();
            usersByDay.merge(d, 1L, Long::sum);
        }

        Map<LocalDate, Long> minutesByDay = new HashMap<>();
        Map<LocalDate, Long> sessionsByDay = new HashMap<>();
        for (Object[] row : studySessionRepository.findCompletedTimestampsAndMinutesSince(
                StudySessionStatus.COMPLETED, sinceInstant)) {
            Instant startedAt = (Instant) row[0];
            int minutes = ((Number) row[1]).intValue();
            LocalDate d = startedAt.atZone(VN_ZONE).toLocalDate();
            minutesByDay.merge(d, (long) minutes, Long::sum);
            sessionsByDay.merge(d, 1L, Long::sum);
        }

        List<DailyPoint> series = new ArrayList<>(safeDays);
        for (int i = 0; i < safeDays; i++) {
            LocalDate d = startDate.plusDays(i);
            series.add(new DailyPoint(
                    d,
                    usersByDay.getOrDefault(d, 0L),
                    minutesByDay.getOrDefault(d, 0L),
                    sessionsByDay.getOrDefault(d, 0L)
            ));
        }

        var engineRooms = gameSessionService.listAllRoomsForAdmin();
        var caroRooms = caroGameService.listAllRoomsForAdmin();
        int liveGameParticipants = engineRooms.stream().mapToInt(GameSessionService.AdminLiveGameRoom::participantCount).sum()
                + caroRooms.stream().mapToInt(CaroGameService.AdminLiveCaroRoom::participantCount).sum();

        LiveMetrics live = new LiveMetrics(
                presenceRegistry.totalOnlineUsers(),
                presenceRegistry.activeRoomCount(),
                engineRooms.size(),
                caroRooms.size(),
                liveGameParticipants
        );

        AlertsSummary alerts = new AlertsSummary(rejectedWishes, flaggedSessions7d, suspendedUsers);

        return new OverviewResponse(
                safeDays,
                totalUsers,
                newUsersInRange,
                suspendedUsers,
                totalFocusMinutes,
                completedSessions,
                cancelledSessions,
                activePublicRooms,
                activePrivateRooms,
                visibleWishes,
                rejectedWishes,
                live,
                alerts,
                series
        );
    }
}
