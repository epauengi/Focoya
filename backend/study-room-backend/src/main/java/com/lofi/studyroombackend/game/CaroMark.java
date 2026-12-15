package com.lofi.studyroombackend.game;

public enum CaroMark {
    X(1),
    O(2);

    private final int value;

    CaroMark(int value) {
        this.value = value;
    }

    public int value() {
        return value;
    }

    public CaroMark opposite() {
        return this == X ? O : X;
    }
}
