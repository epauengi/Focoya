package com.lofi.studyroombackend.service;

import com.lofi.studyroombackend.dto.response.BadgeListResponse;
import com.lofi.studyroombackend.dto.response.BadgeResponse;
import com.lofi.studyroombackend.dto.response.UserBadgeListResponse;
import com.lofi.studyroombackend.dto.response.UserBadgeResponse;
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
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.ZonedDateTime;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;

@Service
public class AchievementServiceImpl implements AchievementService {

    static final String DEFAULT_TIMEZONE = "Asia/Ho_Chi_Minh";
    static final int NIGHT_OWL_END_HOUR_EXCLUSIVE = 5; // 00:00 - 04:59 giờ Việt Nam

    private final BadgeRepository badgeRepository;
    private final UserBadgeRepository userBadgeRepository;
    private final StudySessionRepository studySessionRepository;
    private final GamificationProfileRepository gamificationProfileRepository;
    private final UserRepository userRepository;
    private final Clock clock;

    @Autowired
    public AchievementServiceImpl(BadgeRepository badgeRepository,
                                  UserBadgeRepository userBadgeRepository,
                                  StudySessionRepository studySessionRepository,
                                  GamificationProfileRepository gamificationProfileRepository,
                                  UserRepository userRepository) {
        this(badgeRepository, userBadgeRepository, studySessionRepository,
                gamificationProfileRepository, userRepository, Clock.systemUTC());
    }

    // Constructor nhận Clock để unit test kiểm thử chính xác điều kiện Night Owl và Speed Runner.
    AchievementServiceImpl(BadgeRepository badgeRepository,
                           UserBadgeRepository userBadgeRepository,
                           StudySessionRepository studySessionRepository,
                           GamificationProfileRepository gamificationProfileRepository,
                           UserRepository userRepository,
                           Clock clock) {
        this.badgeRepository = badgeRepository;
        this.userBadgeRepository = userBadgeRepository;
        this.studySessionRepository = studySessionRepository;
        this.gamificationProfileRepository = gamificationProfileRepository;
        this.userRepository = userRepository;
        this.clock = clock;
    }

    @Override
    @Transactional(readOnly = true)
    public BadgeListResponse getAllBadges() {
        List<BadgeResponse> badges = badgeRepository.findAllByOrderByCodeAsc().stream()
                .map(BadgeResponse::new)
                .toList();
        return new BadgeListResponse(badges);
    }

    @Override
    @Transactional(readOnly = true)
    public UserBadgeListResponse getMyBadges(UUID currentUserId) {
        ensureUserExists(currentUserId);
        List<UserBadgeResponse> badges = userBadgeRepository.findByUserIdWithBadge(currentUserId).stream()
                .map(UserBadgeResponse::new)
                .toList();
        return new UserBadgeListResponse(badges);
    }

    @Override
    @Transactional
    public List<BadgeEntity> evaluateAndUnlockBadges(UUID userId) {
        List<BadgeEntity> allBadges = badgeRepository.findAllByOrderByCodeAsc();
        if (allBadges.isEmpty()) {
            return List.of();
        }

        // Lọc sẵn các badge chưa mở khóa để đảm bảo idempotent (không bao giờ lưu trùng).
        Set<UUID> unlockedIds = new HashSet<>(userBadgeRepository.findUnlockedBadgeIdsByUserId(userId));
        List<BadgeEntity> lockedBadges = allBadges.stream()
                .filter(badge -> !unlockedIds.contains(badge.getId()))
                .toList();
        if (lockedBadges.isEmpty()) {
            return List.of();
        }

        Optional<UserEntity> foundUser = userRepository.findById(userId);
        if (foundUser.isEmpty()) {
            return List.of();
        }
        UserEntity user = foundUser.get();

        EvaluationContext context = new EvaluationContext(userId);
        List<BadgeEntity> newlyUnlocked = new ArrayList<>();

        for (BadgeEntity badge : lockedBadges) {
            if (isConditionMet(badge, context)) {
                UserBadgeEntity userBadge = new UserBadgeEntity();
                userBadge.setUser(user);
                userBadge.setBadge(badge);
                userBadgeRepository.save(userBadge);
                unlockedIds.add(badge.getId());
                newlyUnlocked.add(badge);
            }
        }

        return newlyUnlocked;
    }

    private boolean isConditionMet(BadgeEntity badge, EvaluationContext context) {
        String type = badge.getConditionType();
        int target = badge.getConditionValue();
        if (type == null) {
            return false;
        }

        return switch (type) {
            case "COMPLETED_SESSIONS" -> context.completedSessions() >= target;
            case "STREAK_DAYS" -> context.bestStreak() >= target;
            case "TOTAL_STUDY_MINUTES" -> context.totalStudyMinutes() >= target;
            case "DAILY_COMPLETED_SESSIONS" -> context.todayCompletedSessions() >= target;
            case "NIGHT_OWL_SESSION" -> context.isNightOwlNow() && context.completedSessions() >= target;
            default -> false;
        };
    }

    private UserEntity ensureUserExists(UUID userId) {
        Optional<UserEntity> found = userRepository.findById(userId);
        if (found.isEmpty()) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Tài khoản không còn tồn tại");
        }
        return found.get();
    }

    // Cache các chỉ số trong một lần đánh giá để tránh gọi lặp query DB cho từng badge.
    private class EvaluationContext {
        private final UUID userId;
        private final ZoneId zoneId = ZoneId.of(DEFAULT_TIMEZONE);
        private Long completedSessions;
        private Integer bestStreak;
        private Long totalStudyMinutes;
        private Long todayCompletedSessions;

        private EvaluationContext(UUID userId) {
            this.userId = userId;
        }

        private long completedSessions() {
            if (completedSessions == null) {
                completedSessions = studySessionRepository.countByUserIdAndStatus(
                        userId, StudySessionStatus.COMPLETED);
            }
            return completedSessions;
        }

        private int bestStreak() {
            if (bestStreak == null) {
                Optional<GamificationProfileEntity> profile = gamificationProfileRepository.findByUserId(userId);
                bestStreak = profile.map(p -> Math.max(p.getCurrentStreak(), p.getLongestStreak())).orElse(0);
            }
            return bestStreak;
        }

        private long totalStudyMinutes() {
            if (totalStudyMinutes == null) {
                totalStudyMinutes = studySessionRepository.sumDurationMinutes(
                        userId, StudySessionStatus.COMPLETED);
            }
            return totalStudyMinutes;
        }

        private long todayCompletedSessions() {
            if (todayCompletedSessions == null) {
                LocalDate today = LocalDate.now(clock.withZone(zoneId));
                Instant todayStart = today.atStartOfDay(zoneId).toInstant();
                Instant tomorrowStart = today.plusDays(1).atStartOfDay(zoneId).toInstant();
                todayCompletedSessions = studySessionRepository.countByUserIdAndStatusInRange(
                        userId, StudySessionStatus.COMPLETED, todayStart, tomorrowStart);
            }
            return todayCompletedSessions;
        }

        private boolean isNightOwlNow() {
            ZonedDateTime nowLocal = ZonedDateTime.now(clock.withZone(zoneId));
            return nowLocal.getHour() < NIGHT_OWL_END_HOUR_EXCLUSIVE;
        }
    }
}
