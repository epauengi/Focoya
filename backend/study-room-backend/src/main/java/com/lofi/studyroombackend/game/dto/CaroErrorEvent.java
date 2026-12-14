package com.lofi.studyroombackend.game.dto;

import java.util.UUID;

public record CaroErrorEvent(
        String type,
        UUID roomId,
        String clientActionId,
        String code,
        String message
) {
    public static final String TYPE = "CARO_ERROR";

    public static CaroErrorEvent of(UUID roomId, String clientActionId, String code, String message) {
        return new CaroErrorEvent(TYPE, roomId, clientActionId, code, message);
    }
}
