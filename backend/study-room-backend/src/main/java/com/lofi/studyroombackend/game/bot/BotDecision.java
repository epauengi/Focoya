package com.lofi.studyroombackend.game.bot;

import com.fasterxml.jackson.databind.JsonNode;

public record BotDecision(
        String actionType,
        JsonNode payload,
        long delayMs
) {}
