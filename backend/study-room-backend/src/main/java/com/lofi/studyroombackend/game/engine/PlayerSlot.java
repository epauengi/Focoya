package com.lofi.studyroombackend.game.engine;

public enum PlayerSlot {
    P1(1),
    P2(2);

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
            default -> null;
        };
    }
}
