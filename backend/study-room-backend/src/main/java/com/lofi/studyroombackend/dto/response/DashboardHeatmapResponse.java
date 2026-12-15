package com.lofi.studyroombackend.dto.response;

import lombok.Getter;

import java.time.LocalDate;
import java.util.List;

// Dataset heatmap hoạt động học tập theo từng ngày (GET /api/dashboard/heatmap).
@Getter
public class DashboardHeatmapResponse {

    private final LocalDate from;
    private final LocalDate to;
    private final String timezone;
    private final long totalMinutes;
    private final long activeDays;
    private final List<HeatmapDayResponse> days;

    public DashboardHeatmapResponse(LocalDate from,
                                    LocalDate to,
                                    String timezone,
                                    long totalMinutes,
                                    long activeDays,
                                    List<HeatmapDayResponse> days) {
        this.from = from;
        this.to = to;
        this.timezone = timezone;
        this.totalMinutes = totalMinutes;
        this.activeDays = activeDays;
        this.days = days;
    }
}
