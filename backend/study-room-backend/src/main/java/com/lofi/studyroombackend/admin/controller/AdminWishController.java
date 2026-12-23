package com.lofi.studyroombackend.admin.controller;

import com.lofi.studyroombackend.admin.dto.AdminPageResponse;
import com.lofi.studyroombackend.admin.service.AdminAuditService;
import com.lofi.studyroombackend.entity.WishEntity;
import com.lofi.studyroombackend.entity.enums.WishCategory;
import com.lofi.studyroombackend.repository.WishRepository;
import jakarta.validation.Valid;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

import java.time.Instant;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;

@RestController
@RequestMapping("/api/admin/wishes")
@PreAuthorize("hasRole('ADMIN')")
public class AdminWishController {

    public record AdminWishResponse(
            UUID id,
            String content,
            WishCategory category,
            String paperColor,
            String inkColor,
            boolean anonymous,
            boolean fulfilled,
            boolean rejected,
            String rejectionReason,
            int blessingCount,
            UUID authorId,
            String authorDisplayName,
            String authorEmail,
            boolean seededSample,
            Instant createdAt
    ) {}

    public record ModerateWishRequest(boolean rejected, String rejectionReason) {}

    private final WishRepository wishRepository;
    private final AdminAuditService auditService;

    public AdminWishController(WishRepository wishRepository, AdminAuditService auditService) {
        this.wishRepository = wishRepository;
        this.auditService = auditService;
    }

    @GetMapping
    @Transactional(readOnly = true)
    public AdminPageResponse<AdminWishResponse> list(
            @RequestParam(defaultValue = "all") String status,
            @RequestParam(required = false) WishCategory category,
            @RequestParam(required = false, defaultValue = "") String q,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size) {
        String mode = switch (status == null ? "all" : status.trim().toLowerCase(Locale.ROOT)) {
            case "rejected", "active", "fulfilled" -> status.trim().toLowerCase(Locale.ROOT);
            default -> "all";
        };
        int safePage = Math.max(page, 0);
        int safeSize = Math.min(Math.max(size, 1), 100);
        Page<WishEntity> result = wishRepository.searchForAdmin(
                mode,
                category != null,
                category,
                q == null ? "" : q.trim(),
                PageRequest.of(safePage, safeSize, Sort.by(Sort.Direction.DESC, "createdAt"))
        );
        List<AdminWishResponse> items = result.getContent().stream().map(AdminWishController::toResponse).toList();
        return AdminPageResponse.from(result, items);
    }

    @PatchMapping("/{wishId}/moderation")
    @Transactional
    public AdminWishResponse moderate(@AuthenticationPrincipal UUID actorId,
                                      @PathVariable UUID wishId,
                                      @Valid @RequestBody ModerateWishRequest request) {
        WishEntity wish = wishRepository.findById(wishId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Không tìm thấy thẻ điều ước"));

        if (request.rejected()) {
            String reason = AdminAuditService.requireReason(request.rejectionReason(),
                    "Vui lòng nhập lý do ẩn/từ chối điều ước (tối thiểu 5 ký tự)");
            wish.setRejected(true);
            wish.setRejectionReason(reason.length() > 160 ? reason.substring(0, 160) : reason);
        } else {
            wish.setRejected(false);
            wish.setRejectionReason(null);
        }
        wish = wishRepository.save(wish);

        Map<String, Object> meta = new HashMap<>();
        meta.put("content", wish.getContent());
        meta.put("rejected", wish.isRejected());
        if (wish.getRejectionReason() != null) {
            meta.put("rejectionReason", wish.getRejectionReason());
        }
        auditService.record(actorId,
                wish.isRejected() ? "WISH_REJECTED" : "WISH_APPROVED",
                "WISH",
                wishId.toString(),
                wish.isRejected() ? wish.getRejectionReason() : "Duyệt hiển thị lại điều ước",
                meta);
        return toResponse(wish);
    }

    @DeleteMapping("/{wishId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Transactional
    public void delete(@AuthenticationPrincipal UUID actorId,
                       @PathVariable UUID wishId,
                       @RequestParam(defaultValue = "Xóa thẻ điều ước vi phạm") String reason) {
        WishEntity wish = wishRepository.findById(wishId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Không tìm thấy thẻ điều ước"));
        String safeReason = AdminAuditService.requireReason(reason, "Vui lòng nhập lý do xóa điều ước");
        String content = wish.getContent();
        wishRepository.delete(wish);
        auditService.record(actorId, "WISH_DELETED", "WISH", wishId.toString(), safeReason,
                Map.of("content", content));
    }

    private static AdminWishResponse toResponse(WishEntity w) {
        boolean seeded = w.getUser() == null;
        return new AdminWishResponse(
                w.getId(),
                w.getContent(),
                w.getCategory(),
                w.getPaperColor(),
                w.getInkColor(),
                w.isAnonymous(),
                w.isFulfilled(),
                w.isRejected(),
                w.getRejectionReason(),
                w.getBlessingCount(),
                seeded ? null : w.getUser().getId(),
                seeded ? "Điều ước mẫu hệ thống" : w.getUser().getDisplayName(),
                seeded ? null : w.getUser().getEmail(),
                seeded,
                w.getCreatedAt()
        );
    }
}
