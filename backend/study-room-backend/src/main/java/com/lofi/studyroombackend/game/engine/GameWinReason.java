package com.lofi.studyroombackend.game.engine;

public enum GameWinReason {
    NORMAL,
    TIMEOUT,
    RESIGN,
    FORFEIT_DISCONNECT,
    DRAW,
    SCORE_HIGHER,
    ALL_SUNK,
    COMPLETED_FIRST,
    CODE_CRACKED,
    BANKRUPTCY,
    KO
}
