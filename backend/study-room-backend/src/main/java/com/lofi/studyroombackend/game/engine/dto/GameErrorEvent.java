package com.lofi.studyroombackend.game.engine.dto;

import java.util.UUID;

public record GameErrorEvent(
        String type,
        UUID roomId,
        String clientActionId,
        String code,
        String message
) {
    public static final String TYPE = "GAME_ERROR";

    public static GameErrorEvent of(UUID roomId, String clientActionId, String code, String message) {
        return new GameErrorEvent(TYPE, roomId, clientActionId, code, message);
    }
}
