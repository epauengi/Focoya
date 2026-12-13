package com.lofi.studyroombackend.dto.response;

import lombok.Getter;

// Khung giờ tập trung nhất 
@Getter
public class PeakHourStatResponse {

    private final int hour;
    private final long totalMinutes;
    private final long completedSessions;

    public PeakHourStatResponse(int hour, long totalMinutes, long completedSessions) {
        this.hour = hour;
        this.totalMinutes = totalMinutes;
        this.completedSessions = completedSessions;
    }
}
