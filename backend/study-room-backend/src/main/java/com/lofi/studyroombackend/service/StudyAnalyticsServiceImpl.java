package com.lofi.studyroombackend.service;

import com.lofi.studyroombackend.dto.response.DailyStudyStatResponse;
import com.lofi.studyroombackend.dto.response.FavoriteRoomStatResponse;
import com.lofi.studyroombackend.dto.response.PeakHourStatResponse;
import com.lofi.studyroombackend.dto.response.StudyAnalyticsResponse;
import com.lofi.studyroombackend.dto.response.StudySessionHistoryItemResponse;
import com.lofi.studyroombackend.dto.response.StudySessionHistoryResponse;
import com.lofi.studyroombackend.dto.response.WeeklyStudyStatResponse;
import com.lofi.studyroombackend.entity.RoomEntity;
import com.lofi.studyroombackend.entity.StudySessionEntity;
import com.lofi.studyroombackend.entity.enums.StudySessionStatus;
import com.lofi.studyroombackend.repository.StudySessionRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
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
import java.time.ZonedDateTime;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

@Service
public class StudyAnalyticsServiceImpl implements StudyAnalyticsService {

    static final String DEFAULT_TIMEZONE = "Asia/Ho_Chi_Minh";
    static final int DEFAULT_RANGE_DAYS = 7;
    static final int MAX_RANGE_DAYS = 365;
    static final int MAX_PAGE_SIZE = 100;

    private final StudySessionRepository studySessionRepository;
    private final Clock clock;

    @Autowired
    public StudyAnalyticsServiceImpl(StudySessionRepository studySessionRepository) {
        this(studySessionRepository, Clock.systemUTC());
    }

    // Constructor nhận Clock để unit test cố định được "ngày hôm nay", không bị lệ thuộc giờ hệ thống.
    StudyAnalyticsServiceImpl(StudySessionRepository studySessionRepository, Clock clock) {
        this.studySessionRepository = studySessionRepository;
        this.clock = clock;
    }

    @Override
    @Transactional(readOnly = true)
    public StudySessionHistoryResponse getHistory(UUID userId,
                                                  LocalDate from,
                                                  LocalDate to,
                                                  UUID roomId,
                                                  StudySessionStatus status,
                                                  String timezone,
                                                  int page,
                                                  int size) {
        if (page < 0) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Tham số 'page' phải lớn hơn hoặc bằng 0");
        }
        if (size < 1 || size > MAX_PAGE_SIZE) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Tham số 'size' phải nằm trong khoảng 1 đến " + MAX_PAGE_SIZE);
        }

        ZoneId zoneId = resolveZoneId(timezone);
        if (from != null && to != null) {
            validateDateRange(from, to);
        }

        // Chuyển LocalDate theo múi giờ người dùng sang khoảng [fromInstant, toInstant) ở UTC để query DB.
        Instant fromInstant = from == null ? null : from.atStartOfDay(zoneId).toInstant();
        Instant toInstant = to == null ? null : to.plusDays(1).atStartOfDay(zoneId).toInstant();

        Pageable pageable = PageRequest.of(page, size, Sort.by(Sort.Direction.DESC, "startedAt"));
        Page<StudySessionEntity> sessionPage = studySessionRepository.findHistory(
                userId,
                roomId != null,
                roomId,
                status != null,
                status,
                fromInstant != null,
                fromInstant,
                toInstant != null,
                toInstant,
                pageable
        );

        List<StudySessionHistoryItemResponse> items = new ArrayList<>();
        for (StudySessionEntity session : sessionPage.getContent()) {
            items.add(new StudySessionHistoryItemResponse(session));
        }

        return new StudySessionHistoryResponse(
                items,
                sessionPage.getNumber(),
                sessionPage.getSize(),
                sessionPage.getTotalElements(),
                sessionPage.getTotalPages()
        );
    }

    @Override
    @Transactional(readOnly = true)
    public StudyAnalyticsResponse getAnalytics(UUID userId,
                                               LocalDate from,
                                               LocalDate to,
                                               String timezone) {
        ZoneId zoneId = resolveZoneId(timezone);
        LocalDate today = LocalDate.now(clock.withZone(zoneId));

        LocalDate resolvedTo;
        LocalDate resolvedFrom;
        if (from == null && to == null) {
            resolvedTo = today;
            resolvedFrom = today.minusDays(DEFAULT_RANGE_DAYS - 1L);
        } else if (from == null) {
            resolvedTo = to;
            resolvedFrom = to.minusDays(DEFAULT_RANGE_DAYS - 1L);
        } else if (to == null) {
            resolvedFrom = from;
            resolvedTo = today;
        } else {
            resolvedFrom = from;
            resolvedTo = to;
        }

        validateDateRange(resolvedFrom, resolvedTo);

        Instant fromInstant = resolvedFrom.atStartOfDay(zoneId).toInstant();
        Instant toInstant = resolvedTo.plusDays(1).atStartOfDay(zoneId).toInstant();

        List<StudySessionEntity> sessions = studySessionRepository.findSessionsWithRoomInRange(
                userId,
                StudySessionStatus.COMPLETED,
                fromInstant,
                toInstant
        );

        // Khởi tạo sẵn tất cả các ngày và tuần trong khoảng [resolvedFrom, resolvedTo] với giá trị 0
        // để biểu đồ FE có trục thời gian liên tục ngay cả những ngày user không học.
        Map<LocalDate, DailyAccumulator> dailyMap = new LinkedHashMap<>();
        Map<LocalDate, WeeklyAccumulator> weeklyMap = new LinkedHashMap<>();
        for (LocalDate date = resolvedFrom; !date.isAfter(resolvedTo); date = date.plusDays(1)) {
            dailyMap.put(date, new DailyAccumulator(date));
            LocalDate weekStart = date.with(DayOfWeek.MONDAY);
            weeklyMap.computeIfAbsent(weekStart, WeeklyAccumulator::new);
        }

        Map<UUID, RoomAccumulator> roomMap = new HashMap<>();
        Map<Integer, HourAccumulator> hourMap = new HashMap<>();

        long totalMinutes = 0;
        long completedSessions = 0;
        long totalXpEarned = 0;

        for (StudySessionEntity session : sessions) {
            Integer duration = session.getDurationMinutes();
            if (duration == null || duration <= 0) {
                continue;
            }

            int minutes = duration;
            int xp = Math.max(session.getXpEarned(), 0);
            ZonedDateTime startedLocal = session.getStartedAt().atZone(zoneId);
            LocalDate sessionDate = startedLocal.toLocalDate();
            LocalDate weekStart = sessionDate.with(DayOfWeek.MONDAY);
            int hour = startedLocal.getHour();

            totalMinutes += minutes;
            completedSessions++;
            totalXpEarned += xp;

            DailyAccumulator daily = dailyMap.get(sessionDate);
            if (daily != null) {
                daily.add(minutes, xp);
            }

            WeeklyAccumulator weekly = weeklyMap.get(weekStart);
            if (weekly != null) {
                weekly.add(minutes);
            }

            RoomEntity room = session.getRoom();
            if (room != null) {
                roomMap.computeIfAbsent(
                        room.getId(),
                        id -> new RoomAccumulator(id, room.getName(), room.getThemeKey())
                ).add(minutes);
            }

            hourMap.computeIfAbsent(hour, HourAccumulator::new).add(minutes);
        }

        List<DailyStudyStatResponse> dailyStats = new ArrayList<>(dailyMap.size());
        for (DailyAccumulator acc : dailyMap.values()) {
            dailyStats.add(acc.toResponse());
        }

        List<WeeklyStudyStatResponse> weeklyStats = new ArrayList<>(weeklyMap.size());
        for (WeeklyAccumulator acc : weeklyMap.values()) {
            weeklyStats.add(acc.toResponse());
        }

        FavoriteRoomStatResponse favoriteRoom = pickFavoriteRoom(roomMap);
        PeakHourStatResponse peakHour = pickPeakHour(hourMap);

        return new StudyAnalyticsResponse(
                resolvedFrom,
                resolvedTo,
                zoneId.getId(),
                totalMinutes,
                completedSessions,
                totalXpEarned,
                dailyStats,
                weeklyStats,
                favoriteRoom,
                peakHour
        );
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

    private void validateDateRange(LocalDate from, LocalDate to) {
        if (from.isAfter(to)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Ngày bắt đầu phải nhỏ hơn hoặc bằng ngày kết thúc");
        }
        long inclusiveDays = ChronoUnit.DAYS.between(from, to) + 1;
        if (inclusiveDays > MAX_RANGE_DAYS) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Khoảng thời gian thống kê tối đa " + MAX_RANGE_DAYS + " ngày");
        }
    }

    // Ưu tiên tổng phút cao nhất -> số phiên cao nhất -> tên phòng (A-Z) -> UUID để kết quả luôn ổn định.
    private FavoriteRoomStatResponse pickFavoriteRoom(Map<UUID, RoomAccumulator> roomMap) {
        return roomMap.values().stream()
                .max(Comparator
                        .comparingLong((RoomAccumulator r) -> r.totalMinutes)
                        .thenComparingLong(r -> r.completedSessions)
                        .thenComparing(r -> r.roomName == null ? "" : r.roomName, Comparator.reverseOrder())
                        .thenComparing(r -> r.roomId, Comparator.reverseOrder()))
                .map(RoomAccumulator::toResponse)
                .orElse(null);
    }

    // Ưu tiên tổng phút cao nhất -> số phiên cao nhất -> khung giờ sớm hơn (0..23).
    private PeakHourStatResponse pickPeakHour(Map<Integer, HourAccumulator> hourMap) {
        return hourMap.values().stream()
                .max(Comparator
                        .comparingLong((HourAccumulator h) -> h.totalMinutes)
                        .thenComparingLong(h -> h.completedSessions)
                        .thenComparingInt(h -> -h.hour))
                .map(HourAccumulator::toResponse)
                .orElse(null);
    }

    private static class DailyAccumulator {
        private final LocalDate date;
        private long totalMinutes;
        private long completedSessions;
        private long xpEarned;

        private DailyAccumulator(LocalDate date) {
            this.date = date;
        }

        private void add(int minutes, int xp) {
            this.totalMinutes += minutes;
            this.completedSessions++;
            this.xpEarned += xp;
        }

        private DailyStudyStatResponse toResponse() {
            return new DailyStudyStatResponse(date, totalMinutes, completedSessions, xpEarned);
        }
    }

    private static class WeeklyAccumulator {
        private final LocalDate weekStart;
        private final LocalDate weekEnd;
        private long totalMinutes;
        private long completedSessions;

        private WeeklyAccumulator(LocalDate weekStart) {
            this.weekStart = weekStart;
            this.weekEnd = weekStart.plusDays(6);
        }

        private void add(int minutes) {
            this.totalMinutes += minutes;
            this.completedSessions++;
        }

        private WeeklyStudyStatResponse toResponse() {
            return new WeeklyStudyStatResponse(weekStart, weekEnd, totalMinutes, completedSessions);
        }
    }

    private static class RoomAccumulator {
        private final UUID roomId;
        private final String roomName;
        private final String roomTheme;
        private long totalMinutes;
        private long completedSessions;

        private RoomAccumulator(UUID roomId, String roomName, String roomTheme) {
            this.roomId = roomId;
            this.roomName = roomName;
            this.roomTheme = roomTheme;
        }

        private void add(int minutes) {
            this.totalMinutes += minutes;
            this.completedSessions++;
        }

        private FavoriteRoomStatResponse toResponse() {
            return new FavoriteRoomStatResponse(roomId, roomName, roomTheme, totalMinutes, completedSessions);
        }
    }

    private static class HourAccumulator {
        private final int hour;
        private long totalMinutes;
        private long completedSessions;

        private HourAccumulator(int hour) {
            this.hour = hour;
        }

        private void add(int minutes) {
            this.totalMinutes += minutes;
            this.completedSessions++;
        }

        private PeakHourStatResponse toResponse() {
            return new PeakHourStatResponse(hour, totalMinutes, completedSessions);
        }
    }
}
