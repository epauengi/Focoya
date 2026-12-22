package com.lofi.studyroombackend.service;

import com.lofi.studyroombackend.entity.BadgeEntity;
import com.lofi.studyroombackend.event.StudySessionCompletedEvent;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Component;

import java.util.List;

// Lắng nghe sự kiện phiên học COMPLETED từ StudySessionServiceImpl (TSK-20):
// 1. Gọi GamificationService (TSK-25) cộng XP, cập nhật streak và thưởng Daily Goal.
// 2. Gọi AchievementService (TSK-26) kiểm tra và mở khóa huy hiệu mới (idempotent).
@Component
public class GamificationEventListener {

    private final GamificationService gamificationService;
    private final AchievementService achievementService;

    public GamificationEventListener(GamificationService gamificationService,
                                     AchievementService achievementService) {
        this.gamificationService = gamificationService;
        this.achievementService = achievementService;
    }

    // Chạy trong cùng transaction với nơi phát event (finish/start) để XP, streak và badge luôn đồng bộ.
    @EventListener
    public void onStudySessionCompleted(StudySessionCompletedEvent event) {
        int coinsEarned = gamificationService.recordCompletedSession(
                event.getUserId(),
                event.getDurationMinutes(),
                event.getXpEarned()
        );
        event.setCoinsEarned(coinsEarned);
        List<BadgeEntity> newlyUnlocked = achievementService.evaluateAndUnlockBadges(event.getUserId());
        event.addNewlyUnlockedBadges(newlyUnlocked);
    }
}
