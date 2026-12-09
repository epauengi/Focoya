package com.lofi.studyroombackend.game.engine;

import com.lofi.studyroombackend.game.engine.dto.CreateGameRoomRequest;
import com.lofi.studyroombackend.game.engine.dto.GameRoomSummaryResponse;
import com.lofi.studyroombackend.game.engine.dto.JoinGameByCodeRequest;
import jakarta.validation.Valid;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/games")
public class GameRoomController {

    private final GameSessionService sessionService;

    public GameRoomController(GameSessionService sessionService) {
        this.sessionService = sessionService;
    }

    @GetMapping("/catalog")
    public ResponseEntity<List<GameCatalogEntry>> listCatalog() {
        return ResponseEntity.ok()
                .cacheControl(CacheControl.noStore())
                .body(sessionService.listCatalog());
    }

    @GetMapping("/rooms")
    public ResponseEntity<List<GameRoomSummaryResponse>> listPublicRooms(
            @RequestParam(required = false) String gameType,
            @AuthenticationPrincipal UUID userId) {
        return ResponseEntity.ok()
                .cacheControl(CacheControl.noStore())
                .body(sessionService.listPublicRooms(gameType, userId));
    }

    @PostMapping("/rooms")
    public ResponseEntity<GameRoomSummaryResponse> createRoom(
            @Valid @RequestBody CreateGameRoomRequest request,
            @AuthenticationPrincipal UUID userId) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .cacheControl(CacheControl.noStore())
                .body(sessionService.createRoom(request, userId));
    }

    @GetMapping("/rooms/{roomId}")
    public ResponseEntity<GameRoomSummaryResponse> getRoom(
            @PathVariable UUID roomId,
            @AuthenticationPrincipal UUID userId) {
        return ResponseEntity.ok()
                .cacheControl(CacheControl.noStore())
                .body(sessionService.getRoom(roomId, userId));
    }

    @PostMapping("/rooms/join-by-code")
    public ResponseEntity<GameRoomSummaryResponse> joinByCode(
            @Valid @RequestBody JoinGameByCodeRequest request,
            @AuthenticationPrincipal UUID userId) {
        return ResponseEntity.ok()
                .cacheControl(CacheControl.noStore())
                .body(sessionService.joinByInviteCode(request.getInviteCode(), userId));
    }
}
