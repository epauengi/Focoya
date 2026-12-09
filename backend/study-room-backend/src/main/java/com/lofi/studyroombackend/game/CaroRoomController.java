package com.lofi.studyroombackend.game;

import com.lofi.studyroombackend.game.dto.CaroRoomSummaryResponse;
import com.lofi.studyroombackend.game.dto.CreateCaroRoomRequest;
import com.lofi.studyroombackend.game.dto.JoinCaroByCodeRequest;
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
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/games/caro/rooms")
public class CaroRoomController {

    private final CaroGameService gameService;

    public CaroRoomController(CaroGameService gameService) {
        this.gameService = gameService;
    }

    @GetMapping
    public ResponseEntity<List<CaroRoomSummaryResponse>> listPublicRooms(@AuthenticationPrincipal UUID userId) {
        return ResponseEntity.ok()
                .cacheControl(CacheControl.noStore())
                .body(gameService.listPublicRooms(userId));
    }

    @PostMapping
    public ResponseEntity<CaroRoomSummaryResponse> createRoom(@Valid @RequestBody CreateCaroRoomRequest request,
                                                              @AuthenticationPrincipal UUID userId) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .cacheControl(CacheControl.noStore())
                .body(gameService.createRoom(request, userId));
    }

    @GetMapping("/{roomId}")
    public ResponseEntity<CaroRoomSummaryResponse> getRoom(@PathVariable UUID roomId,
                                                           @AuthenticationPrincipal UUID userId) {
        return ResponseEntity.ok()
                .cacheControl(CacheControl.noStore())
                .body(gameService.getRoom(roomId, userId));
    }

    @PostMapping("/join-by-code")
    public ResponseEntity<CaroRoomSummaryResponse> joinByCode(@Valid @RequestBody JoinCaroByCodeRequest request,
                                                              @AuthenticationPrincipal UUID userId) {
        return ResponseEntity.ok()
                .cacheControl(CacheControl.noStore())
                .body(gameService.joinByInviteCode(request.getInviteCode(), userId));
    }
}
