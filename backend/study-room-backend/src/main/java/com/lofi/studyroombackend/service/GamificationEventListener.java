package com.lofi.studyroombackend.service;

import com.lofi.studyroombackend.event.StudySessionCompletedEvent;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Component;

// Lắng nghe sự kiện phiên học COMPLETED từ StudySessionServiceImpl (TSK-20)
// và chuyển giao cho GamificationService (TSK-25) cộng XP, cập nhật streak và thưởng Daily Goal.
@Component
public class GamificationEventListener {

    private final GamificationService gamificationService;

    public GamificationEventListener(GamificationService gamificationService) {
        this.gamificationService = gamificationService;
    }

    // Chạy trong cùng transaction với nơi phát event (finish/start) để XP/streak luôn đồng bộ với phiên học.
    @EventListener
    public void onStudySessionCompleted(StudySessionCompletedEvent event) {
        gamificationService.recordCompletedSession(
                event.getUserId(),
                event.getDurationMinutes(),
                event.getXpEarned()
        );
    }
}
