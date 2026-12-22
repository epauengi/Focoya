package com.lofi.studyroombackend.game.bot;

import com.lofi.studyroombackend.game.engine.PlayerSlot;

import java.nio.charset.StandardCharsets;
import java.util.UUID;

/**
 * Deterministic Bot identities with valid v2 preset /character avatar keys so every Bot renders
 * as a complete 3D chibi character across Monopoly, Ludo, Werewolf, and Duel stages.
 */
public record BotProfile(UUID botId, String displayName, String avatarKey) {

    public static BotProfile forSlot(PlayerSlot slot, BotDifficulty difficulty) {
        PlayerSlot safeSlot = slot == null ? PlayerSlot.P2 : slot;
        BotDifficulty safeDiff = difficulty == null ? BotDifficulty.MEDIUM : difficulty;
        UUID id = UUID.nameUUIDFromBytes(
                ("focoya-bot:" + safeSlot.name() + ":" + safeDiff.name()).getBytes(StandardCharsets.UTF_8)
        );
        return switch (safeSlot) {
            case P1 -> new BotProfile(id, "Bot Doraemon", "char:v2:p:s8");
            case P2 -> new BotProfile(id, "Bot Chiikawa", "char:v2:p:s9");
            case P3 -> new BotProfile(id, "Bot Shizuka", "char:v2:p:s10");
            case P4 -> new BotProfile(id, "Bot Noel", "char:v2:p:s7");
            case P5 -> new BotProfile(id, "Bot Chibi Lam", "char:v2:p:s3");
            case P6 -> new BotProfile(id, "Bot Phù Thủy", "char:v2:p:s11");
        };
    }
}
