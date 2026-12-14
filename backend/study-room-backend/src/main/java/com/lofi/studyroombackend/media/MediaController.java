package com.lofi.studyroombackend.media;

import com.lofi.studyroombackend.media.dto.MediaItemResponse;
import com.lofi.studyroombackend.media.dto.ResolveMediaRequest;
import jakarta.validation.Valid;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.UUID;
import java.util.concurrent.TimeUnit;

@RestController
@RequestMapping("/api/media")
public class MediaController {

    private final MediaService mediaService;

    public MediaController(MediaService mediaService) {
        this.mediaService = mediaService;
    }

    @GetMapping("/presets")
    public ResponseEntity<List<MediaItemResponse>> getPresets() {
        return ResponseEntity.ok()
                .cacheControl(CacheControl.maxAge(30, TimeUnit.MINUTES))
                .body(mediaService.getPresets());
    }

    @PostMapping("/resolve")
    public ResponseEntity<MediaItemResponse> resolve(@Valid @RequestBody ResolveMediaRequest request,
                                                     @AuthenticationPrincipal UUID userId) {
        return ResponseEntity.ok()
                .cacheControl(CacheControl.noStore())
                .body(mediaService.resolve(request.url(), userId));
    }
}
