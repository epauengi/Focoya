package com.lofi.studyroombackend.game.engine;

import java.util.List;

public enum PlayerSlot {
    P1(1),
    P2(2),
    P3(3),
    P4(4);

    private final int value;

    PlayerSlot(int value) {
        this.value = value;
    }

    public int value() {
        return value;
    }

    public PlayerSlot opposite() {
        return this == P1 ? P2 : P1;
    }

    public static PlayerSlot fromValue(int value) {
        return switch (value) {
            case 1 -> P1;
            case 2 -> P2;
            case 3 -> P3;
            case 4 -> P4;
            default -> null;
        };
    }

    public static List<PlayerSlot> slotsForCount(int count) {
        if (count <= 2) {
            return List.of(P1, P2);
        }
        if (count == 3) {
            return List.of(P1, P2, P3);
        }
        return List.of(P1, P2, P3, P4);
    }
}
