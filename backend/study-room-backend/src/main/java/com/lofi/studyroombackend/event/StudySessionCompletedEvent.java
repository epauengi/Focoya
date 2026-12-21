package com.lofi.studyroombackend.event;

import com.lofi.studyroombackend.entity.BadgeEntity;
import lombok.Getter;

import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.UUID;

// "Tin báo" phát ra khi một phiên học được công nhận (COMPLETED).
// StudySessionServiceImpl phát tin này, GamificationEventListener nghe và cộng XP.
// Nhờ vậy phần lưu phiên học không cần biết XP, streak, badge được tính thế nào.
@Getter
public class StudySessionCompletedEvent {

    private final UUID sessionId;
    private final UUID userId;
    private final int durationMinutes;
    private final int xpEarned;
    private final List<BadgeEntity> newlyUnlockedBadges = new ArrayList<>();

    public StudySessionCompletedEvent(UUID sessionId, UUID userId, int durationMinutes, int xpEarned) {
        this.sessionId = sessionId;
        this.userId = userId;
        this.durationMinutes = durationMinutes;
        this.xpEarned = xpEarned;
    }

    public void addNewlyUnlockedBadges(List<BadgeEntity> badges) {
        if (badges != null && !badges.isEmpty()) {
            newlyUnlockedBadges.addAll(badges);
        }
    }

    public List<BadgeEntity> getNewlyUnlockedBadges() {
        return Collections.unmodifiableList(newlyUnlockedBadges);
    }
}
