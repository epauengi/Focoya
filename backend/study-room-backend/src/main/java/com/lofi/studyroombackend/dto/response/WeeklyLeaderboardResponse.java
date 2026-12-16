package com.lofi.studyroombackend.dto.response;

import lombok.Getter;

import java.time.LocalDate;
import java.util.List;

// Kết quả bảng xếp hạng tuần (GET /api/leaderboard/weekly).
// currentUserEntry là thứ hạng của user đang đăng nhập (kể cả khi ngoài top limit hoặc chưa có phút học nào -> rank = null/0).
@Getter
public class WeeklyLeaderboardResponse {

    private final LocalDate weekStart;
    private final LocalDate weekEnd;
    private final String timezone;
    private final List<LeaderboardEntryResponse> entries;
    private final LeaderboardEntryResponse currentUserEntry;

    public WeeklyLeaderboardResponse(LocalDate weekStart,
                                     LocalDate weekEnd,
                                     String timezone,
                                     List<LeaderboardEntryResponse> entries,
                                     LeaderboardEntryResponse currentUserEntry) {
        this.weekStart = weekStart;
        this.weekEnd = weekEnd;
        this.timezone = timezone;
        this.entries = entries;
        this.currentUserEntry = currentUserEntry;
    }
}
