package com.lofi.studyroombackend.game.engine;

import com.fasterxml.jackson.annotation.JsonCreator;
import com.fasterxml.jackson.annotation.JsonValue;

import java.util.Locale;

public enum GameType {
    GOMOKU("gomoku"),
    BATTLESHIP("battleship"),
    NUMBER_RACE("number-race"),
    CONNECT_FOUR("connect-four"),
    DOTS_AND_BOXES("dots-and-boxes"),
    MEMORY_MATCH("memory-match"),
    REACTION_BATTLE("reaction-battle"),
    MATH_DUEL("math-duel"),
    REVERSI("reversi"),
    BULLS_AND_COWS("bulls-and-cows"),
    MANCALA("mancala"),
    ULTIMATE_TTT("ultimate-ttt"),
    CHECKERS("checkers"),
    HEX("hex"),
    WORD_DUEL("word-duel"),
    MONOPOLY("monopoly"),
    LUDO("ludo"),
    WEREWOLF("werewolf"),
    SOLO_ARENA("solo-arena");

    private final String slug;

    GameType(String slug) {
        this.slug = slug;
    }

    @JsonValue
    public String slug() {
        return slug;
    }

    @JsonCreator
    public static GameType fromSlug(String raw) {
        if (raw == null || raw.isBlank()) {
            return null;
        }
        String normalized = raw.trim().toLowerCase(Locale.ROOT);
        if ("caro".equals(normalized)) {
            return GOMOKU;
        }
        for (GameType type : values()) {
            if (type.slug.equals(normalized) || type.name().toLowerCase(Locale.ROOT).equals(normalized)) {
                return type;
            }
        }
        return null;
    }
}
