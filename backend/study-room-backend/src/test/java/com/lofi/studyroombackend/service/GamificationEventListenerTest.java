package com.lofi.studyroombackend.service;

import com.lofi.studyroombackend.entity.BadgeEntity;
import com.lofi.studyroombackend.event.StudySessionCompletedEvent;
import org.junit.jupiter.api.Test;
import org.mockito.InOrder;

import java.util.List;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.mockito.Mockito.inOrder;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

// Unit test cho GamificationEventListener: đảm bảo cộng XP/streak xong rồi mới xét mở khóa badge.
class GamificationEventListenerTest {

    @Test
    void recordsGamificationBeforeEvaluatingBadges() {
        GamificationService gamificationService = mock(GamificationService.class);
        AchievementService achievementService = mock(AchievementService.class);
        GamificationEventListener listener = new GamificationEventListener(gamificationService, achievementService);

        UUID sessionId = UUID.randomUUID();
        UUID userId = UUID.randomUUID();
        BadgeEntity firstStep = new BadgeEntity();
        firstStep.setId(UUID.randomUUID());
        firstStep.setCode("FIRST_STEP");
        firstStep.setName("First Step");
        when(gamificationService.recordCompletedSession(userId, 25, 25)).thenReturn(300);
        when(achievementService.evaluateAndUnlockBadges(userId)).thenReturn(List.of(firstStep));

        StudySessionCompletedEvent event = new StudySessionCompletedEvent(sessionId, userId, 25, 25);

        listener.onStudySessionCompleted(event);

        InOrder order = inOrder(gamificationService, achievementService);
        order.verify(gamificationService).recordCompletedSession(userId, 25, 25);
        order.verify(achievementService).evaluateAndUnlockBadges(userId);
        assertEquals(300, event.getCoinsEarned());
        assertEquals(1, event.getNewlyUnlockedBadges().size());
        assertEquals("FIRST_STEP", event.getNewlyUnlockedBadges().get(0).getCode());
    }
}
