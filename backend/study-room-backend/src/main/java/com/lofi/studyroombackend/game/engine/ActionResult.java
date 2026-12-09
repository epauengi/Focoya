package com.lofi.studyroombackend.game.engine;

public record ActionResult(
        boolean accepted,
        String errorCode,
        String errorMessage,
        boolean stateChanged,
        boolean matchFinished,
        PlayerSlot winner,
        GameWinReason winReason,
        boolean resetTurnTimer,
        ScheduledTickRequest nextTick
) {
    public static ActionResult ok(boolean resetTurnTimer) {
        return new ActionResult(true, null, null, true, false, null, null, resetTurnTimer, null);
    }

    public static ActionResult ok(boolean resetTurnTimer, ScheduledTickRequest nextTick) {
        return new ActionResult(true, null, null, true, false, null, null, resetTurnTimer, nextTick);
    }

    public static ActionResult finished(PlayerSlot winner, GameWinReason reason) {
        return new ActionResult(true, null, null, true, true, winner, reason, false, null);
    }

    public static ActionResult rejected(String code, String message) {
        return new ActionResult(false, code, message, false, false, null, null, false, null);
    }

    public static ActionResult noop() {
        return new ActionResult(true, null, null, false, false, null, null, false, null);
    }
}
