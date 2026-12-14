package com.lofi.studyroombackend.dto.response;

import com.lofi.studyroombackend.entity.RoomEntity;
import com.lofi.studyroombackend.entity.StudySessionEntity;
import lombok.Getter;

import java.time.Instant;
import java.util.UUID;

// Một dòng trong lịch sử phiên học 
// Gắn sẵn roomName và roomTheme để FE hiển thị 
@Getter
public class StudySessionHistoryItemResponse {

    private final UUID id;
    private final UUID roomId;
    private final String roomName;
    private final String roomTheme;
    private final String status;
    private final Instant startedAt;
    private final Instant endedAt;
    private final Integer durationMinutes;
    private final int xpEarned;

    public StudySessionHistoryItemResponse(StudySessionEntity session) {
        RoomEntity room = session.getRoom();
        this.id = session.getId();
        this.roomId = room.getId();
        this.roomName = room.getName();
        this.roomTheme = room.getThemeKey();
        this.status = session.getStatus().name();
        this.startedAt = session.getStartedAt();
        this.endedAt = session.getEndedAt();
        this.durationMinutes = session.getDurationMinutes();
        this.xpEarned = session.getXpEarned();
    }
}
