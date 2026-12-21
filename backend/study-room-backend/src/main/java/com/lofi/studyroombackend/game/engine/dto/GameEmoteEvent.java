package com.lofi.studyroombackend.game.engine.dto;

import java.time.Instant;
import java.util.UUID;

public record GameEmoteEvent(
        String type,
        UUID roomId,
        UUID senderId,
        String senderSlot,
        String displayName,
        String emoteCode,
        Instant sentAt
) {
    public static final String TYPE = "GAME_EMOTE";

    public static GameEmoteEvent of(
            UUID roomId,
            UUID senderId,
            String senderSlot,
            String displayName,
            String emoteCode,
            Instant sentAt
    ) {
        return new GameEmoteEvent(TYPE, roomId, senderId, senderSlot, displayName, emoteCode, sentAt);
    }
}
