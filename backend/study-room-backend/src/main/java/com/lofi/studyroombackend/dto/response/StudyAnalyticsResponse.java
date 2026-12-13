package com.lofi.studyroombackend.dto.response;

import lombok.Getter;

import java.time.LocalDate;
import java.util.List;

// Phản hồi tổng hợp cho API thống kê học tập 
@Getter
public class StudyAnalyticsResponse {

    private final LocalDate from;
    private final LocalDate to;
    private final String timezone;
    private final long totalMinutes;
    private final long completedSessions;
    private final long totalXpEarned;
    private final List<DailyStudyStatResponse> daily;
    private final List<WeeklyStudyStatResponse> weekly;
    private final FavoriteRoomStatResponse favoriteRoom;
    private final PeakHourStatResponse peakHour;

    public StudyAnalyticsResponse(LocalDate from,
                                  LocalDate to,
                                  String timezone,
                                  long totalMinutes,
                                  long completedSessions,
                                  long totalXpEarned,
                                  List<DailyStudyStatResponse> daily,
                                  List<WeeklyStudyStatResponse> weekly,
                                  FavoriteRoomStatResponse favoriteRoom,
                                  PeakHourStatResponse peakHour) {
        this.from = from;
        this.to = to;
        this.timezone = timezone;
        this.totalMinutes = totalMinutes;
        this.completedSessions = completedSessions;
        this.totalXpEarned = totalXpEarned;
        this.daily = daily;
        this.weekly = weekly;
        this.favoriteRoom = favoriteRoom;
        this.peakHour = peakHour;
    }
}
