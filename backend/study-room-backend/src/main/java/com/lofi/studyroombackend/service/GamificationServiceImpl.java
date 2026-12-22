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
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.time.Clock;
import java.time.DateTimeException;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.Optional;
import java.util.UUID;

@Service
public class GamificationServiceImpl implements GamificationService {

    static final String DEFAULT_TIMEZONE = "Asia/Ho_Chi_Minh";
    static final int DEFAULT_DAILY_GOAL_MINUTES = 60;
    static final int DAILY_GOAL_BONUS_XP = 20;
    static final int COINS_PER_MINUTE = 10;
    static final int POMODORO_BONUS_MINUTES = 25;
    static final int POMODORO_BONUS_COINS = 50;
    static final int DEEP_FOCUS_BONUS_MINUTES = 50;
    static final int DEEP_FOCUS_BONUS_COINS = 150;
    static final int DAILY_GOAL_BONUS_COINS = 200;
    static final int STREAK_TIER_1_DAYS = 3;
    static final int STREAK_TIER_1_BONUS_PERCENT = 20;
    static final int STREAK_TIER_2_DAYS = 7;
    static final int STREAK_TIER_2_BONUS_PERCENT = 40;

    private final GamificationProfileRepository gamificationProfileRepository;
    private final StudySessionRepository studySessionRepository;
    private final UserRepository userRepository;
    private final Clock clock;

    @Autowired
    public GamificationServiceImpl(GamificationProfileRepository gamificationProfileRepository,
                                   StudySessionRepository studySessionRepository,
                                   UserRepository userRepository) {
        this(gamificationProfileRepository, studySessionRepository, userRepository, Clock.systemUTC());
    }

    // Constructor nhận Clock để unit test cố định ngày hôm nay, kiểm thử chuẩn 4 nhánh streak & daily goal.
    GamificationServiceImpl(GamificationProfileRepository gamificationProfileRepository,
                            StudySessionRepository studySessionRepository,
                            UserRepository userRepository,
                            Clock clock) {
        this.gamificationProfileRepository = gamificationProfileRepository;
        this.studySessionRepository = studySessionRepository;
        this.userRepository = userRepository;
        this.clock = clock;
    }

    @Override
    @Transactional(readOnly = true)
    public GamificationProfileResponse getMyGamification(UUID currentUserId, String timezone) {
        ensureUserExists(currentUserId);
        ZoneId zoneId = resolveZoneId(timezone);
        LocalDate today = LocalDate.now(clock.withZone(zoneId));

        long todayMinutes = sumTodayMinutes(currentUserId, today, zoneId);

        Optional<GamificationProfileEntity> found = gamificationProfileRepository.findByUserId(currentUserId);
        if (found.isEmpty()) {
            return new GamificationProfileResponse(0, 0, 0, null, DEFAULT_DAILY_GOAL_MINUTES, todayMinutes, 0);
        }

        GamificationProfileEntity profile = found.get();
        int effectiveCurrentStreak = resolveEffectiveStreak(profile, today);

        return new GamificationProfileResponse(
                profile.getTotalXp(),
                effectiveCurrentStreak,
                profile.getLongestStreak(),
                profile.getLastStudyDate(),
                profile.getDailyGoalMinutes(),
                todayMinutes,
                profile.getFocusCoins()
        );
    }

    @Override
    @Transactional
    public DailyGoalResponse updateDailyGoal(UUID currentUserId, UpdateDailyGoalRequest request) {
        GamificationProfileEntity profile = findOrCreateProfile(currentUserId);
        profile.setDailyGoalMinutes(request.getDailyGoalMinutes());
        gamificationProfileRepository.save(profile);
        return new DailyGoalResponse(profile.getDailyGoalMinutes());
    }

    @Override
    @Transactional
    public int recordCompletedSession(UUID userId, int durationMinutes, int xpEarned) {
        GamificationProfileEntity profile = findOrCreateProfile(userId);

        ZoneId streakZone = ZoneId.of(DEFAULT_TIMEZONE);
        LocalDate today = LocalDate.now(clock.withZone(streakZone));

        updateStreak(profile, today);

        // StudySessionServiceImpl đã saveAndFlush phiên COMPLETED trước khi phát event,
        // nên tổng phút hôm nay đã bao gồm durationMinutes của phiên vừa hoàn thành.
        long todayMinutes = sumTodayMinutes(userId, today, streakZone);
        long previousTodayMinutes = Math.max(0L, todayMinutes - Math.max(durationMinutes, 0));
        boolean dailyGoalJustReached = durationMinutes > 0
                && previousTodayMinutes < profile.getDailyGoalMinutes()
                && todayMinutes >= profile.getDailyGoalMinutes();
        int bonusXp = dailyGoalJustReached ? DAILY_GOAL_BONUS_XP : 0;

        int safeEarned = Math.max(xpEarned, 0);
        int earnedCoins = calculateSessionCoins(
                durationMinutes, profile.getCurrentStreak(), dailyGoalJustReached);
        profile.setTotalXp(profile.getTotalXp() + safeEarned + bonusXp);
        profile.setFocusCoins(profile.getFocusCoins() + earnedCoins);
        gamificationProfileRepository.save(profile);
        return earnedCoins;
    }

    static int calculateSessionCoins(int durationMinutes, int currentStreak, boolean dailyGoalJustReached) {
        int safeMinutes = Math.max(durationMinutes, 0);
        if (safeMinutes == 0) {
            return 0;
        }
        int baseCoins = safeMinutes * COINS_PER_MINUTE;
        int streakPercent = currentStreak >= STREAK_TIER_2_DAYS
                ? STREAK_TIER_2_BONUS_PERCENT
                : (currentStreak >= STREAK_TIER_1_DAYS ? STREAK_TIER_1_BONUS_PERCENT : 0);
        int streakBonus = (baseCoins * streakPercent) / 100;
        int durationBonus = safeMinutes >= DEEP_FOCUS_BONUS_MINUTES
                ? DEEP_FOCUS_BONUS_COINS
                : (safeMinutes >= POMODORO_BONUS_MINUTES ? POMODORO_BONUS_COINS : 0);
        int dailyGoalBonus = dailyGoalJustReached ? DAILY_GOAL_BONUS_COINS : 0;
        return baseCoins + streakBonus + durationBonus + dailyGoalBonus;
    }

    private void updateStreak(GamificationProfileEntity profile, LocalDate today) {
        LocalDate lastStudyDate = profile.getLastStudyDate();
        if (lastStudyDate == null) {
            profile.setCurrentStreak(1);
            profile.setLongestStreak(Math.max(profile.getLongestStreak(), 1));
            profile.setLastStudyDate(today);
            return;
        }

        if (lastStudyDate.equals(today)) {
            // Đã học hôm nay rồi -> giữ nguyên chuỗi, không cộng trùng.
            return;
        }

        if (lastStudyDate.equals(today.minusDays(1))) {
            int nextStreak = profile.getCurrentStreak() + 1;
            profile.setCurrentStreak(nextStreak);
            profile.setLongestStreak(Math.max(profile.getLongestStreak(), nextStreak));
            profile.setLastStudyDate(today);
            return;
        }

        if (lastStudyDate.isBefore(today.minusDays(1))) {
            // Nghỉ cách ít nhất 1 ngày -> reset chuỗi về 1, vẫn giữ nguyên longestStreak.
            profile.setCurrentStreak(1);
            profile.setLongestStreak(Math.max(profile.getLongestStreak(), 1));
            profile.setLastStudyDate(today);
        }
    }

    // Nếu hôm qua không học (lastStudyDate < today - 1) thì chuỗi hiện tại coi như đã đứt (0).
    private int resolveEffectiveStreak(GamificationProfileEntity profile, LocalDate today) {
        LocalDate lastStudyDate = profile.getLastStudyDate();
        if (lastStudyDate == null || lastStudyDate.isBefore(today.minusDays(1))) {
            return 0;
        }
        return profile.getCurrentStreak();
    }

    private long sumTodayMinutes(UUID userId, LocalDate today, ZoneId zoneId) {
        Instant todayStart = today.atStartOfDay(zoneId).toInstant();
        Instant tomorrowStart = today.plusDays(1).atStartOfDay(zoneId).toInstant();
        return studySessionRepository.sumDurationMinutesInRange(
                userId, StudySessionStatus.COMPLETED, todayStart, tomorrowStart);
    }

    private GamificationProfileEntity findOrCreateProfile(UUID userId) {
        Optional<GamificationProfileEntity> found = gamificationProfileRepository.findByUserId(userId);
        if (found.isPresent()) {
            return found.get();
        }
        UserEntity user = ensureUserExists(userId);
        GamificationProfileEntity profile = new GamificationProfileEntity();
        profile.setUser(user);
        return profile;
    }

    private UserEntity ensureUserExists(UUID userId) {
        Optional<UserEntity> found = userRepository.findById(userId);
        if (found.isEmpty()) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Tài khoản không còn tồn tại");
        }
        return found.get();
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
