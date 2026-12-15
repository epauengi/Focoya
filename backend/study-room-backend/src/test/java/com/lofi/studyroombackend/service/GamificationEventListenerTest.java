package com.lofi.studyroombackend.service;

import com.lofi.studyroombackend.event.StudySessionCompletedEvent;
import org.junit.jupiter.api.Test;

import java.util.UUID;

import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;

// Unit test cho GamificationEventListener: đảm bảo event từ TSK-20 được chuyển tiếp đúng sang GamificationService.
class GamificationEventListenerTest {

    @Test
    void delegatesCompletedSessionEventToGamificationService() {
        GamificationService gamificationService = mock(GamificationService.class);
        GamificationEventListener listener = new GamificationEventListener(gamificationService);

        UUID sessionId = UUID.randomUUID();
        UUID userId = UUID.randomUUID();
        StudySessionCompletedEvent event = new StudySessionCompletedEvent(sessionId, userId, 25, 25);

        listener.onStudySessionCompleted(event);

        verify(gamificationService).recordCompletedSession(userId, 25, 25);
    }
}
