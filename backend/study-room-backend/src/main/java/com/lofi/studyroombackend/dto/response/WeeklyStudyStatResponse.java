package com.lofi.studyroombackend.dto.response;

import lombok.Getter;

import java.time.LocalDate;

// Thống kê học tập gộp theo tuần ISO 
@Getter
public class WeeklyStudyStatResponse {

    private final LocalDate weekStart;
    private final LocalDate weekEnd;
    private final long totalMinutes;
    private final long completedSessions;

    public WeeklyStudyStatResponse(LocalDate weekStart,
                                   LocalDate weekEnd,
                                   long totalMinutes,
                                   long completedSessions) {
        this.weekStart = weekStart;
        this.weekEnd = weekEnd;
        this.totalMinutes = totalMinutes;
        this.completedSessions = completedSessions;
    }
}
