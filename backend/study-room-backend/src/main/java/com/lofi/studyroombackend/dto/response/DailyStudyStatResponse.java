package com.lofi.studyroombackend.dto.response;

import lombok.Getter;

import java.time.LocalDate;

// Thống kê học tập gộp theo từng ngày
@Getter
public class DailyStudyStatResponse {

    private final LocalDate date;
    private final long totalMinutes;
    private final long completedSessions;
    private final long xpEarned;

    public DailyStudyStatResponse(LocalDate date, long totalMinutes, long completedSessions, long xpEarned) {
        this.date = date;
        this.totalMinutes = totalMinutes;
        this.completedSessions = completedSessions;
        this.xpEarned = xpEarned;
    }
}
