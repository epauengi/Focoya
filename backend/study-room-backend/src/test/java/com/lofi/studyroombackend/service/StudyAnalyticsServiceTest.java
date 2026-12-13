package com.lofi.studyroombackend.service;

import com.lofi.studyroombackend.dto.response.StudyAnalyticsResponse;
import com.lofi.studyroombackend.dto.response.StudySessionHistoryResponse;
import com.lofi.studyroombackend.entity.RoomEntity;
import com.lofi.studyroombackend.entity.StudySessionEntity;
import com.lofi.studyroombackend.entity.enums.StudySessionStatus;
import com.lofi.studyroombackend.repository.StudySessionRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.Pageable;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.List;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class StudyAnalyticsServiceTest {

    // Cố định thời điểm hiện tại: 2026-10-26 08:00 UTC (15:00 giờ Việt Nam, Thứ Hai).
    private static final Clock FIXED_CLOCK = Clock.fixed(Instant.parse("2026-10-26T08:00:00Z"), ZoneOffset.UTC);

    @Mock
    private StudySessionRepository studySessionRepository;

    private StudyAnalyticsServiceImpl service;

    @BeforeEach
    void setUp() {
        service = new StudyAnalyticsServiceImpl(studySessionRepository, FIXED_CLOCK);
    }

    @Test
    void getAnalytics_emptySessions_returnsDefaultSevenDaysWithZerosAndNullHighlights() {
        UUID userId = UUID.randomUUID();
        when(studySessionRepository.findSessionsWithRoomInRange(
                eq(userId), eq(StudySessionStatus.COMPLETED), any(Instant.class), any(Instant.class)))
                .thenReturn(List.of());

        StudyAnalyticsResponse response = service.getAnalytics(userId, null, null, null);

        assertEquals(LocalDate.of(2026, 10, 20), response.getFrom());
        assertEquals(LocalDate.of(2026, 10, 26), response.getTo());
        assertEquals("Asia/Ho_Chi_Minh", response.getTimezone());
        assertEquals(0, response.getTotalMinutes());
        assertEquals(0, response.getCompletedSessions());
        assertEquals(0, response.getTotalXpEarned());
        assertEquals(7, response.getDaily().size());
        assertEquals(2, response.getWeekly().size()); // Tuần 19/10-25/10 và tuần 26/10-01/11
        assertNull(response.getFavoriteRoom());
        assertNull(response.getPeakHour());
    }

    @Test
    void getAnalytics_aggregatesDailyWeeklyFavoriteRoomAndPeakHourAcrossMidnightTimezone() {
        UUID userId = UUID.randomUUID();
        RoomEntity cafe = room(UUID.randomUUID(), "Rainy Paris Café", "Café");
        RoomEntity library = room(UUID.randomUUID(), "Midnight Library", "Library");

        // 1) 2026-10-25 14:00 UTC = 2026-10-25 21:00 VN (Chủ Nhật, tuần 19/10-25/10)
        StudySessionEntity s1 = completedSession(cafe, "2026-10-25T14:00:00Z", 25, 10);
        // 2) 2026-10-25 14:30 UTC = 2026-10-25 21:30 VN (Chủ Nhật, cùng khung giờ 21h)
        StudySessionEntity s2 = completedSession(cafe, "2026-10-25T14:30:00Z", 50, 20);
        // 3) 2026-10-25 17:30 UTC = 2026-10-26 00:30 VN (Thứ Hai, sang ngày & tuần mới ở giờ VN!)
        StudySessionEntity s3 = completedSession(library, "2026-10-25T17:30:00Z", 30, 10);

        when(studySessionRepository.findSessionsWithRoomInRange(
                eq(userId),
                eq(StudySessionStatus.COMPLETED),
                eq(Instant.parse("2026-10-24T17:00:00Z")), // 2026-10-25 00:00 +07:00
                eq(Instant.parse("2026-10-26T17:00:00Z")))) // 2026-10-27 00:00 +07:00 (exclusive)
                .thenReturn(List.of(s1, s2, s3));

        StudyAnalyticsResponse response = service.getAnalytics(
                userId,
                LocalDate.of(2026, 10, 25),
                LocalDate.of(2026, 10, 26),
                "Asia/Ho_Chi_Minh"
        );

        assertEquals(105, response.getTotalMinutes());
        assertEquals(3, response.getCompletedSessions());
        assertEquals(40, response.getTotalXpEarned());

        // Daily: 25/10 có 75 phút (2 phiên), 26/10 có 30 phút (1 phiên do chuyển múi giờ VN)
        assertEquals(2, response.getDaily().size());
        assertEquals(LocalDate.of(2026, 10, 25), response.getDaily().get(0).getDate());
        assertEquals(75, response.getDaily().get(0).getTotalMinutes());
        assertEquals(2, response.getDaily().get(0).getCompletedSessions());
        assertEquals(30, response.getDaily().get(0).getXpEarned());

        assertEquals(LocalDate.of(2026, 10, 26), response.getDaily().get(1).getDate());
        assertEquals(30, response.getDaily().get(1).getTotalMinutes());
        assertEquals(1, response.getDaily().get(1).getCompletedSessions());
        assertEquals(10, response.getDaily().get(1).getXpEarned());

        // Weekly: cắt qua mốc Thứ Hai 26/10
        assertEquals(2, response.getWeekly().size());
        assertEquals(LocalDate.of(2026, 10, 19), response.getWeekly().get(0).getWeekStart());
        assertEquals(75, response.getWeekly().get(0).getTotalMinutes());
        assertEquals(LocalDate.of(2026, 10, 26), response.getWeekly().get(1).getWeekStart());
        assertEquals(30, response.getWeekly().get(1).getTotalMinutes());

        // Favorite room: Rainy Paris Café (75 phút, 2 phiên)
        assertEquals(cafe.getId(), response.getFavoriteRoom().getRoomId());
        assertEquals("Rainy Paris Café", response.getFavoriteRoom().getRoomName());
        assertEquals(75, response.getFavoriteRoom().getTotalMinutes());
        assertEquals(2, response.getFavoriteRoom().getCompletedSessions());

        // Peak hour: 21h VN (75 phút, 2 phiên)
        assertEquals(21, response.getPeakHour().getHour());
        assertEquals(75, response.getPeakHour().getTotalMinutes());
        assertEquals(2, response.getPeakHour().getCompletedSessions());
    }

    @Test
    void getAnalytics_tieBreakers_preferMoreSessionsThenEarlierHour() {
        UUID userId = UUID.randomUUID();
        RoomEntity roomA = room(UUID.randomUUID(), "Room A", "Café");
        RoomEntity roomB = room(UUID.randomUUID(), "Room B", "Library");

        // Room A: 1 phiên 50p (lúc 09:00 UTC)
        // Room B: 2 phiên 25p = 50p (lúc 10:00 UTC) -> thắng tie-breaker nhờ nhiều phiên hơn
        StudySessionEntity s1 = completedSession(roomA, "2026-10-26T09:00:00Z", 50, 10);
        StudySessionEntity s2 = completedSession(roomB, "2026-10-26T10:00:00Z", 25, 10);
        StudySessionEntity s3 = completedSession(roomB, "2026-10-26T10:30:00Z", 25, 10);

        when(studySessionRepository.findSessionsWithRoomInRange(
                eq(userId), eq(StudySessionStatus.COMPLETED), any(Instant.class), any(Instant.class)))
                .thenReturn(List.of(s1, s2, s3));

        StudyAnalyticsResponse response = service.getAnalytics(
                userId,
                LocalDate.of(2026, 10, 26),
                LocalDate.of(2026, 10, 26),
                "UTC"
        );

        assertEquals(roomB.getId(), response.getFavoriteRoom().getRoomId());
        assertEquals(10, response.getPeakHour().getHour());
    }

    @Test
    void getAnalytics_invalidRangeOrTimezone_throwsBadRequest() {
        UUID userId = UUID.randomUUID();

        ResponseStatusException reversedDates = assertThrows(ResponseStatusException.class, () ->
                service.getAnalytics(userId, LocalDate.of(2026, 10, 27), LocalDate.of(2026, 10, 26), "UTC"));
        assertEquals(HttpStatus.BAD_REQUEST, reversedDates.getStatusCode());

        ResponseStatusException tooLong = assertThrows(ResponseStatusException.class, () ->
                service.getAnalytics(userId, LocalDate.of(2025, 1, 1), LocalDate.of(2026, 10, 26), "UTC"));
        assertEquals(HttpStatus.BAD_REQUEST, tooLong.getStatusCode());

        ResponseStatusException badTz = assertThrows(ResponseStatusException.class, () ->
                service.getAnalytics(userId, LocalDate.of(2026, 10, 20), LocalDate.of(2026, 10, 26), "Mars/Phobos"));
        assertEquals(HttpStatus.BAD_REQUEST, badTz.getStatusCode());
    }

    @Test
    void getHistory_appliesFiltersAndMapsRoomMetadata() {
        UUID userId = UUID.randomUUID();
        UUID roomId = UUID.randomUUID();
        RoomEntity cafe = room(roomId, "Rainy Paris Café", "Café");
        StudySessionEntity session = completedSession(cafe, "2026-10-26T02:00:00Z", 25, 10);

        when(studySessionRepository.findHistory(
                eq(userId),
                eq(true), eq(roomId),
                eq(true), eq(StudySessionStatus.COMPLETED),
                eq(true), eq(Instant.parse("2026-10-25T17:00:00Z")),
                eq(true), eq(Instant.parse("2026-10-26T17:00:00Z")),
                any(Pageable.class)))
                .thenReturn(new PageImpl<>(List.of(session)));

        StudySessionHistoryResponse response = service.getHistory(
                userId,
                LocalDate.of(2026, 10, 26),
                LocalDate.of(2026, 10, 26),
                roomId,
                StudySessionStatus.COMPLETED,
                "Asia/Ho_Chi_Minh",
                0,
                10
        );

        assertEquals(1, response.getSessions().size());
        assertEquals("Rainy Paris Café", response.getSessions().get(0).getRoomName());
        assertEquals("Café", response.getSessions().get(0).getRoomTheme());
        assertEquals(25, response.getSessions().get(0).getDurationMinutes());

        ArgumentCaptor<Pageable> pageableCaptor = ArgumentCaptor.forClass(Pageable.class);
        verify(studySessionRepository).findHistory(
                eq(userId), eq(true), eq(roomId), eq(true), eq(StudySessionStatus.COMPLETED),
                eq(true), any(Instant.class), eq(true), any(Instant.class), pageableCaptor.capture());
        assertEquals(0, pageableCaptor.getValue().getPageNumber());
        assertEquals(10, pageableCaptor.getValue().getPageSize());
    }

    @Test
    void getHistory_invalidPagination_throwsBadRequest() {
        UUID userId = UUID.randomUUID();

        ResponseStatusException negativePage = assertThrows(ResponseStatusException.class, () ->
                service.getHistory(userId, null, null, null, null, null, -1, 20));
        assertEquals(HttpStatus.BAD_REQUEST, negativePage.getStatusCode());

        ResponseStatusException zeroSize = assertThrows(ResponseStatusException.class, () ->
                service.getHistory(userId, null, null, null, null, null, 0, 0));
        assertEquals(HttpStatus.BAD_REQUEST, zeroSize.getStatusCode());

        ResponseStatusException hugeSize = assertThrows(ResponseStatusException.class, () ->
                service.getHistory(userId, null, null, null, null, null, 0, 101));
        assertEquals(HttpStatus.BAD_REQUEST, hugeSize.getStatusCode());
    }

    private RoomEntity room(UUID id, String name, String theme) {
        RoomEntity room = new RoomEntity();
        room.setId(id);
        room.setName(name);
        room.setThemeKey(theme);
        return room;
    }

    private StudySessionEntity completedSession(RoomEntity room, String startedAtIso, int durationMinutes, int xp) {
        StudySessionEntity session = new StudySessionEntity();
        session.setId(UUID.randomUUID());
        session.setRoom(room);
        session.setStatus(StudySessionStatus.COMPLETED);
        Instant started = Instant.parse(startedAtIso);
        session.setStartedAt(started);
        session.setEndedAt(started.plusSeconds(durationMinutes * 60L));
        session.setDurationMinutes(durationMinutes);
        session.setXpEarned(xp);
        return session;
    }
}
