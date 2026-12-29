package com.lofi.studyroombackend.controller;

import com.lofi.studyroombackend.service.SoloArenaRosterService;
import com.lofi.studyroombackend.service.SoloArenaRosterService.SoloArenaRosterResponse;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.UUID;

@RestController
@RequestMapping("/api/games/solo-arena")
public class SoloArenaRosterController {

    private final SoloArenaRosterService rosterService;

    public SoloArenaRosterController(SoloArenaRosterService rosterService) {
        this.rosterService = rosterService;
    }

    @GetMapping("/roster")
    public ResponseEntity<SoloArenaRosterResponse> getRoster(@AuthenticationPrincipal UUID userId) {
        return ResponseEntity.ok()
                .cacheControl(CacheControl.noStore())
                .body(rosterService.getRosterForUser(userId));
    }
}
