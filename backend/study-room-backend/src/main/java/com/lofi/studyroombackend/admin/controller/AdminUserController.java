package com.lofi.studyroombackend.admin.controller;

import com.lofi.studyroombackend.admin.dto.AdminPageResponse;
import com.lofi.studyroombackend.admin.service.AdminUserService;
import com.lofi.studyroombackend.entity.enums.UserRole;
import com.lofi.studyroombackend.entity.enums.UserStatus;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.time.Instant;
import java.util.UUID;

@RestController
@RequestMapping("/api/admin/users")
@PreAuthorize("hasRole('ADMIN')")
public class AdminUserController {

    public record UpdateRoleRequest(@NotNull UserRole role, @NotBlank String reason) {}
    public record UpdateStatusRequest(@NotNull UserStatus status, Instant suspendedUntil, @NotBlank String reason) {}
    public record UpdateProfileRequest(String displayName, String bio, @NotBlank String reason) {}
    public record AdjustGamificationRequest(int deltaCoins, int deltaXp, @NotBlank String reason) {}
    public record ReasonRequest(@NotBlank String reason) {}

    private final AdminUserService adminUserService;

    public AdminUserController(AdminUserService adminUserService) {
        this.adminUserService = adminUserService;
    }

    @GetMapping
    public AdminPageResponse<AdminUserService.AdminUserSummary> list(
            @RequestParam(required = false, defaultValue = "") String q,
            @RequestParam(required = false) UserRole role,
            @RequestParam(required = false) UserStatus status,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size) {
        return adminUserService.listUsers(q, role, status, page, size);
    }

    @GetMapping("/{userId}")
    public AdminUserService.AdminUserDetail detail(@PathVariable UUID userId) {
        return adminUserService.getUserDetail(userId);
    }

    @PatchMapping("/{userId}/role")
    public AdminUserService.AdminUserSummary updateRole(
            @AuthenticationPrincipal UUID actorId,
            @PathVariable UUID userId,
            @Valid @RequestBody UpdateRoleRequest request) {
        return adminUserService.updateRole(actorId, userId, request.role(), request.reason());
    }

    @PatchMapping("/{userId}/status")
    public AdminUserService.AdminUserSummary updateStatus(
            @AuthenticationPrincipal UUID actorId,
            @PathVariable UUID userId,
            @Valid @RequestBody UpdateStatusRequest request) {
        return adminUserService.updateStatus(actorId, userId, request.status(), request.suspendedUntil(), request.reason());
    }

    @PatchMapping("/{userId}/profile")
    public AdminUserService.AdminUserSummary updateProfile(
            @AuthenticationPrincipal UUID actorId,
            @PathVariable UUID userId,
            @Valid @RequestBody UpdateProfileRequest request) {
        return adminUserService.updateProfile(actorId, userId, request.displayName(), request.bio(), request.reason());
    }

    @PostMapping("/{userId}/gamification-adjust")
    public AdminUserService.AdminUserSummary adjustGamification(
            @AuthenticationPrincipal UUID actorId,
            @PathVariable UUID userId,
            @Valid @RequestBody AdjustGamificationRequest request) {
        return adminUserService.adjustGamification(
                actorId, userId, request.deltaCoins(), request.deltaXp(), request.reason());
    }

    @PostMapping("/{userId}/character-items/{itemId}")
    public ResponseEntity<Void> grantItem(
            @AuthenticationPrincipal UUID actorId,
            @PathVariable UUID userId,
            @PathVariable UUID itemId,
            @Valid @RequestBody ReasonRequest request) {
        adminUserService.grantCharacterItem(actorId, userId, itemId, request.reason());
        return ResponseEntity.noContent().build();
    }

    @DeleteMapping("/{userId}/character-items/{itemId}")
    public ResponseEntity<Void> revokeItem(
            @AuthenticationPrincipal UUID actorId,
            @PathVariable UUID userId,
            @PathVariable UUID itemId,
            @RequestParam String reason) {
        adminUserService.revokeCharacterItem(actorId, userId, itemId, reason);
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/{userId}/badges/{badgeId}")
    public ResponseEntity<Void> grantBadge(
            @AuthenticationPrincipal UUID actorId,
            @PathVariable UUID userId,
            @PathVariable UUID badgeId,
            @Valid @RequestBody ReasonRequest request) {
        adminUserService.grantBadge(actorId, userId, badgeId, request.reason());
        return ResponseEntity.noContent().build();
    }

    @DeleteMapping("/{userId}/badges/{badgeId}")
    public ResponseEntity<Void> revokeBadge(
            @AuthenticationPrincipal UUID actorId,
            @PathVariable UUID userId,
            @PathVariable UUID badgeId,
            @RequestParam String reason) {
        adminUserService.revokeBadge(actorId, userId, badgeId, reason);
        return ResponseEntity.noContent().build();
    }
}
