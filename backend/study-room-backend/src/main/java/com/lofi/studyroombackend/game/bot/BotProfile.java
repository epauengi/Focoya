package com.lofi.studyroombackend.game.bot;

import com.lofi.studyroombackend.game.engine.PlayerSlot;

import java.nio.charset.StandardCharsets;
import java.util.UUID;

/**
 * Deterministic Bot identities with valid /character avatar keys so every Bot renders
 * as a complete 3D KayKit character inside 3D boards like Vietnam Monopoly.
 */
public record BotProfile(UUID botId, String displayName, String avatarKey) {

    public static BotProfile forSlot(PlayerSlot slot, BotDifficulty difficulty) {
        PlayerSlot safeSlot = slot == null ? PlayerSlot.P2 : slot;
        BotDifficulty safeDiff = difficulty == null ? BotDifficulty.MEDIUM : difficulty;
        UUID id = UUID.nameUUIDFromBytes(
                ("focoya-bot:" + safeSlot.name() + ":" + safeDiff.name()).getBytes(StandardCharsets.UTF_8)
        );
        return switch (safeSlot) {
            case P1 -> new BotProfile(id, "Bot Tiên Phong", "char:v1:p0:h1:o0:a1:u1");
            case P2 -> new BotProfile(id, "Bot Hải Âu", "char:v1:p1:h2:o9:a2:u2");
            case P3 -> new BotProfile(id, "Bot Kiến Trúc", "char:v1:p2:h4:o3:a6:u3");
            case P4 -> new BotProfile(id, "Bot Tỷ Phú", "char:v1:p4:h7:o8:a5:u4");
        };
    }
}
