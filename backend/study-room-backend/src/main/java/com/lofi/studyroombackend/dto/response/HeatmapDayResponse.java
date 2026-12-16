package com.lofi.studyroombackend.dto.response;

import lombok.Getter;

import java.time.LocalDate;

// Một ô ngày trong heatmap hoạt động (intensity từ 0 đến 4 để FE tô màu theo mức độ học).
@Getter
public class HeatmapDayResponse {

    private final LocalDate date;
    private final long totalMinutes;
    private final long completedSessions;
    private final int intensity;

    public HeatmapDayResponse(LocalDate date, long totalMinutes, long completedSessions, int intensity) {
        this.date = date;
        this.totalMinutes = totalMinutes;
        this.completedSessions = completedSessions;
        this.intensity = intensity;
    }
}
