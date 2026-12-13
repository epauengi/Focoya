package com.lofi.studyroombackend.dto.response;

import lombok.Getter;

import java.util.UUID;

// Phòng học yêu thích: phòng có tổng số phút hoàn thành nhiều nhất trong khoảng thời gian thống kê.
@Getter
public class FavoriteRoomStatResponse {

    private final UUID roomId;
    private final String roomName;
    private final String roomTheme;
    private final long totalMinutes;
    private final long completedSessions;

    public FavoriteRoomStatResponse(UUID roomId,
                                    String roomName,
                                    String roomTheme,
                                    long totalMinutes,
                                    long completedSessions) {
        this.roomId = roomId;
        this.roomName = roomName;
        this.roomTheme = roomTheme;
        this.totalMinutes = totalMinutes;
        this.completedSessions = completedSessions;
    }
}
