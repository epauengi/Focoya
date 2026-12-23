package com.lofi.studyroombackend.admin.controller;

import com.lofi.studyroombackend.admin.service.AdminAuditService;
import com.lofi.studyroombackend.media.MediaPresetEntity;
import com.lofi.studyroombackend.media.MediaPresetRepository;
import com.lofi.studyroombackend.media.MediaService;
import com.lofi.studyroombackend.media.dto.MediaItemResponse;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;
import java.util.Map;
import java.util.UUID;

@RestController
@RequestMapping("/api/admin/media-presets")
@PreAuthorize("hasRole('ADMIN')")
public class AdminMediaController {

    public record CreateMediaPresetRequest(
            @NotBlank String url,
            @Size(max = 200) String title,
            @Size(max = 40) String category,
            Integer sortOrder,
            Boolean active
    ) {}

    public record UpdateMediaPresetRequest(
            @Size(max = 200) String title,
            @Size(max = 40) String category,
            Integer sortOrder,
            Boolean active
    ) {}

    private final MediaPresetRepository repository;
    private final MediaService mediaService;
    private final AdminAuditService auditService;

    public AdminMediaController(MediaPresetRepository repository,
                                MediaService mediaService,
                                AdminAuditService auditService) {
        this.repository = repository;
        this.mediaService = mediaService;
        this.auditService = auditService;
    }

    @GetMapping
    @Transactional(readOnly = true)
    public List<MediaPresetEntity> list() {
        return repository.findAllByOrderBySortOrderAscCreatedAtAsc();
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @Transactional
    public MediaPresetEntity create(@AuthenticationPrincipal UUID actorId,
                                    @Valid @RequestBody CreateMediaPresetRequest request) {
        MediaItemResponse resolved = mediaService.resolve(request.url(), null);
        if (repository.existsByExternalKey(resolved.id())) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Playlist này đã có trong kho nhạc");
        }
        MediaPresetEntity entity = new MediaPresetEntity();
        entity.setExternalKey(resolved.id());
        entity.setProvider(resolved.provider());
        entity.setMediaType(resolved.mediaType());
        entity.setExternalId(resolved.externalId());
        entity.setCanonicalUrl(resolved.canonicalUrl());
        entity.setEmbedUrl(resolved.embedUrl());
        entity.setTitle((request.title() != null && !request.title().isBlank())
                ? request.title().trim()
                : resolved.title());
        entity.setAuthorName(resolved.authorName());
        entity.setThumbnailUrl(resolved.thumbnailUrl());
        entity.setCategory((request.category() != null && !request.category().isBlank())
                ? request.category().trim()
                : "Tập trung");
        entity.setSortOrder(request.sortOrder() == null ? (int) repository.count() + 1 : request.sortOrder());
        entity.setActive(request.active() == null || request.active());
        entity = repository.save(entity);

        auditService.record(actorId, "MEDIA_PRESET_CREATED", "MEDIA_PRESET", entity.getId().toString(),
                "Thêm playlist curated mới", Map.of("title", entity.getTitle(), "provider", entity.getProvider().name()));
        return entity;
    }

    @PatchMapping("/{presetId}")
    @Transactional
    public MediaPresetEntity update(@AuthenticationPrincipal UUID actorId,
                                    @PathVariable UUID presetId,
                                    @Valid @RequestBody UpdateMediaPresetRequest request) {
        MediaPresetEntity entity = repository.findById(presetId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Không tìm thấy playlist"));
        if (request.title() != null && !request.title().isBlank()) {
            entity.setTitle(request.title().trim());
        }
        if (request.category() != null && !request.category().isBlank()) {
            entity.setCategory(request.category().trim());
        }
        if (request.sortOrder() != null) {
            entity.setSortOrder(request.sortOrder());
        }
        if (request.active() != null) {
            entity.setActive(request.active());
        }
        entity = repository.save(entity);
        auditService.record(actorId, "MEDIA_PRESET_UPDATED", "MEDIA_PRESET", presetId.toString(),
                "Cập nhật playlist curated", Map.of("title", entity.getTitle(), "active", entity.isActive()));
        return entity;
    }

    @DeleteMapping("/{presetId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Transactional
    public void delete(@AuthenticationPrincipal UUID actorId, @PathVariable UUID presetId) {
        MediaPresetEntity entity = repository.findById(presetId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Không tìm thấy playlist"));
        String title = entity.getTitle();
        repository.delete(entity);
        auditService.record(actorId, "MEDIA_PRESET_DELETED", "MEDIA_PRESET", presetId.toString(),
                "Xóa playlist khỏi kho nhạc", Map.of("title", title));
    }
}
