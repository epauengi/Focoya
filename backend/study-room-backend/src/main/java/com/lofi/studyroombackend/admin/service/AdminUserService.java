package com.lofi.studyroombackend.admin.service;

import com.lofi.studyroombackend.admin.dto.AdminPageResponse;
import com.lofi.studyroombackend.entity.BadgeEntity;
import com.lofi.studyroombackend.entity.CharacterItemEntity;
import com.lofi.studyroombackend.entity.GamificationProfileEntity;
import com.lofi.studyroombackend.entity.RoomEntity;
import com.lofi.studyroombackend.entity.StudySessionEntity;
import com.lofi.studyroombackend.entity.UserBadgeEntity;
import com.lofi.studyroombackend.entity.UserCharacterItemEntity;
import com.lofi.studyroombackend.entity.UserEntity;
import com.lofi.studyroombackend.entity.WishEntity;
import com.lofi.studyroombackend.entity.enums.ItemUnlockSource;
import com.lofi.studyroombackend.entity.enums.RoomVisibility;
import com.lofi.studyroombackend.entity.enums.StudySessionStatus;
import com.lofi.studyroombackend.entity.enums.UserRole;
import com.lofi.studyroombackend.entity.enums.UserStatus;
import com.lofi.studyroombackend.game.CaroGameService;
import com.lofi.studyroombackend.game.engine.GameSessionService;
import com.lofi.studyroombackend.realtime.RoomPresenceService;
import com.lofi.studyroombackend.repository.BadgeRepository;
import com.lofi.studyroombackend.repository.CharacterItemRepository;
import com.lofi.studyroombackend.repository.GamificationProfileRepository;
import com.lofi.studyroombackend.repository.RoomRepository;
import com.lofi.studyroombackend.repository.StudySessionRepository;
import com.lofi.studyroombackend.repository.UserBadgeRepository;
import com.lofi.studyroombackend.repository.UserCharacterItemRepository;
import com.lofi.studyroombackend.repository.UserRepository;
import com.lofi.studyroombackend.repository.WishRepository;
import com.lofi.studyroombackend.security.UserAccessGuard;
import com.lofi.studyroombackend.service.GamificationCalculator;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.web.server.ResponseStatusException;

import java.time.Instant;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

@Service
public class AdminUserService {

    public record AdminUserSummary(
            UUID id,
            String email,
            String displayName,
            String avatarKey,
            UserRole role,
            UserStatus status,
            Instant suspendedUntil,
            String suspensionReason,
            int totalXp,
            int level,
            int focusCoins,
            int currentStreak,
            long totalMinutes,
            long completedSessions,
            long activePrivateRooms,
            Instant createdAt
    ) {}

    public record OwnedRoomSummary(UUID id, String name, String inviteCode, int maxSlots, boolean active, Instant createdAt) {}
    public record RecentSessionSummary(UUID id, String roomName, StudySessionStatus status, Integer durationMinutes, int xpEarned, Instant startedAt) {}
    public record RecentWishSummary(UUID id, String content, String category, boolean anonymous, boolean rejected, boolean fulfilled, Instant createdAt) {}
    public record OwnedBadgeSummary(UUID id, String code, String name, Instant unlockedAt) {}
    public record OwnedItemSummary(UUID id, String code, String name, String category, String source, Instant unlockedAt) {}

    public record AdminUserDetail(
            UUID id,
            String email,
            String displayName,
            String bio,
            String avatarKey,
            UserRole role,
            UserStatus status,
            Instant suspendedUntil,
            String suspensionReason,
            int totalXp,
            int level,
            String levelTitle,
            int focusCoins,
            int currentStreak,
            int longestStreak,
            int dailyGoalMinutes,
            long totalMinutes,
            long completedSessions,
            List<OwnedRoomSummary> ownedRooms,
            List<OwnedBadgeSummary> badges,
            List<OwnedItemSummary> characterItems,
            List<RecentSessionSummary> recentSessions,
            List<RecentWishSummary> recentWishes,
            Instant createdAt,
            Instant updatedAt
    ) {}

    private final UserRepository userRepository;
    private final GamificationProfileRepository gamificationProfileRepository;
    private final StudySessionRepository studySessionRepository;
    private final RoomRepository roomRepository;
    private final WishRepository wishRepository;
    private final UserBadgeRepository userBadgeRepository;
    private final BadgeRepository badgeRepository;
    private final UserCharacterItemRepository userCharacterItemRepository;
    private final CharacterItemRepository characterItemRepository;
    private final UserAccessGuard userAccessGuard;
    private final RoomPresenceService roomPresenceService;
    private final GameSessionService gameSessionService;
    private final CaroGameService caroGameService;
    private final AdminAuditService auditService;

    public AdminUserService(UserRepository userRepository,
                            GamificationProfileRepository gamificationProfileRepository,
                            StudySessionRepository studySessionRepository,
                            RoomRepository roomRepository,
                            WishRepository wishRepository,
                            UserBadgeRepository userBadgeRepository,
                            BadgeRepository badgeRepository,
                            UserCharacterItemRepository userCharacterItemRepository,
                            CharacterItemRepository characterItemRepository,
                            UserAccessGuard userAccessGuard,
                            RoomPresenceService roomPresenceService,
                            GameSessionService gameSessionService,
                            CaroGameService caroGameService,
                            AdminAuditService auditService) {
        this.userRepository = userRepository;
        this.gamificationProfileRepository = gamificationProfileRepository;
        this.studySessionRepository = studySessionRepository;
        this.roomRepository = roomRepository;
        this.wishRepository = wishRepository;
        this.userBadgeRepository = userBadgeRepository;
        this.badgeRepository = badgeRepository;
        this.userCharacterItemRepository = userCharacterItemRepository;
        this.characterItemRepository = characterItemRepository;
        this.userAccessGuard = userAccessGuard;
        this.roomPresenceService = roomPresenceService;
        this.gameSessionService = gameSessionService;
        this.caroGameService = caroGameService;
        this.auditService = auditService;
    }

    @Transactional(readOnly = true)
    public AdminPageResponse<AdminUserSummary> listUsers(String q, UserRole role, UserStatus status, int page, int size) {
        int safePage = Math.max(page, 0);
        int safeSize = Math.min(Math.max(size, 1), 100);
        Page<UserEntity> userPage = userRepository.searchForAdmin(
                q == null ? "" : q.trim(),
                role != null,
                role,
                status != null,
                status,
                PageRequest.of(safePage, safeSize, Sort.by(Sort.Direction.DESC, "createdAt"))
        );

        List<UserEntity> users = userPage.getContent();
        if (users.isEmpty()) {
            return AdminPageResponse.from(userPage, List.of());
        }

        List<UUID> userIds = users.stream().map(UserEntity::getId).toList();

        // Batch fetch to prevent N+1 queries.
        Map<UUID, GamificationProfileEntity> gpMap = new HashMap<>();
        for (GamificationProfileEntity gp : gamificationProfileRepository.findByUserIdIn(userIds)) {
            gpMap.put(gp.getUser().getId(), gp);
        }

        Map<UUID, long[]> sessionAggMap = new HashMap<>();
        for (Object[] row : studySessionRepository.aggregateByUserIds(userIds, StudySessionStatus.COMPLETED)) {
            UUID uid = (UUID) row[0];
            long mins = ((Number) row[1]).longValue();
            long count = ((Number) row[2]).longValue();
            sessionAggMap.put(uid, new long[]{mins, count});
        }

        Map<UUID, Long> privateRoomMap = new HashMap<>();
        for (Object[] row : roomRepository.countActiveRoomsByOwners(userIds, RoomVisibility.PRIVATE)) {
            privateRoomMap.put((UUID) row[0], ((Number) row[1]).longValue());
        }

        List<AdminUserSummary> items = users.stream().map(u -> {
            GamificationProfileEntity gp = gpMap.get(u.getId());
            int totalXp = gp == null ? 0 : gp.getTotalXp();
            int level = GamificationCalculator.calculateLevel(totalXp);
            long[] agg = sessionAggMap.getOrDefault(u.getId(), new long[]{0L, 0L});
            return new AdminUserSummary(
                    u.getId(),
                    u.getEmail(),
                    u.getDisplayName(),
                    u.getAvatarKey(),
                    u.getRole(),
                    u.getStatus(),
                    u.getSuspendedUntil(),
                    u.getSuspensionReason(),
                    totalXp,
                    level,
                    gp == null ? 0 : gp.getFocusCoins(),
                    gp == null ? 0 : gp.getCurrentStreak(),
                    agg[0],
                    agg[1],
                    privateRoomMap.getOrDefault(u.getId(), 0L),
                    u.getCreatedAt()
            );
        }).toList();

        return AdminPageResponse.from(userPage, items);
    }

    @Transactional(readOnly = true)
    public AdminUserDetail getUserDetail(UUID userId) {
        UserEntity user = userRepository.findById(userId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Không tìm thấy người dùng"));
        GamificationProfileEntity gp = gamificationProfileRepository.findByUserId(userId).orElse(null);
        int totalXp = gp == null ? 0 : gp.getTotalXp();
        int level = GamificationCalculator.calculateLevel(totalXp);

        long totalMinutes = studySessionRepository.sumDurationMinutes(userId, StudySessionStatus.COMPLETED);
        long completedSessions = studySessionRepository.countByUserIdAndStatus(userId, StudySessionStatus.COMPLETED);

        List<OwnedRoomSummary> ownedRooms = roomRepository.findByOwnerIdOrderByCreatedAtDesc(userId).stream()
                .map(r -> new OwnedRoomSummary(r.getId(), r.getName(), r.getInviteCode(), r.getMaxSlots(), r.isActive(), r.getCreatedAt()))
                .toList();

        List<OwnedBadgeSummary> badges = userBadgeRepository.findByUserIdWithBadge(userId).stream()
                .map(ub -> new OwnedBadgeSummary(ub.getBadge().getId(), ub.getBadge().getCode(), ub.getBadge().getName(), ub.getUnlockedAt()))
                .toList();

        List<OwnedItemSummary> items = userCharacterItemRepository.findByUserId(userId).stream()
                .map(ui -> new OwnedItemSummary(
                        ui.getItem().getId(),
                        ui.getItem().getCode(),
                        ui.getItem().getName(),
                        ui.getItem().getCategory().name(),
                        ui.getSource().name(),
                        ui.getUnlockedAt()
                ))
                .toList();

        List<RecentSessionSummary> sessions = studySessionRepository.findRecentByUserId(userId, PageRequest.of(0, 10)).stream()
                .map(s -> new RecentSessionSummary(s.getId(), s.getRoom().getName(), s.getStatus(), s.getDurationMinutes(), s.getXpEarned(), s.getStartedAt()))
                .toList();

        List<RecentWishSummary> wishes = wishRepository.findTop10ByUserIdOrderByCreatedAtDesc(userId).stream()
                .map(w -> new RecentWishSummary(w.getId(), w.getContent(), w.getCategory().name(), w.isAnonymous(), w.isRejected(), w.isFulfilled(), w.getCreatedAt()))
                .toList();

        return new AdminUserDetail(
                user.getId(),
                user.getEmail(),
                user.getDisplayName(),
                user.getBio(),
                user.getAvatarKey(),
                user.getRole(),
                user.getStatus(),
                user.getSuspendedUntil(),
                user.getSuspensionReason(),
                totalXp,
                level,
                GamificationCalculator.levelTitle(level),
                gp == null ? 0 : gp.getFocusCoins(),
                gp == null ? 0 : gp.getCurrentStreak(),
                gp == null ? 0 : gp.getLongestStreak(),
                gp == null ? 60 : gp.getDailyGoalMinutes(),
                totalMinutes,
                completedSessions,
                ownedRooms,
                badges,
                items,
                sessions,
                wishes,
                user.getCreatedAt(),
                user.getUpdatedAt()
        );
    }

    @Transactional
    public AdminUserSummary updateRole(UUID actorId, UUID targetUserId, UserRole newRole, String rawReason) {
        if (newRole == null) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Vai trò không hợp lệ");
        }
        String reason = AdminAuditService.requireReason(rawReason, "Vui lòng nhập lý do đổi vai trò (tối thiểu 5 ký tự)");

        if (actorId.equals(targetUserId) && newRole != UserRole.ADMIN) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Không thể tự hạ quyền quản trị của chính mình");
        }

        UserEntity target = userRepository.findByIdForUpdate(targetUserId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Không tìm thấy người dùng"));
        UserRole previous = target.getRole();
        if (previous == newRole) {
            return buildSingleSummary(target);
        }

        if (previous == UserRole.ADMIN && newRole != UserRole.ADMIN) {
            long activeAdmins = userRepository.countByRoleAndStatus(UserRole.ADMIN, UserStatus.ACTIVE);
            if (activeAdmins <= 1) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Không thể hạ quyền quản trị viên hoạt động cuối cùng");
            }
        }

        target.setRole(newRole);
        target.setTokenVersion(target.getTokenVersion() + 1);
        target = userRepository.save(target);
        userAccessGuard.evict(targetUserId);

        auditService.record(actorId, "USER_ROLE_CHANGED", "USER", targetUserId.toString(), reason,
                Map.of("from", previous.name(), "to", newRole.name(), "email", target.getEmail()));
        return buildSingleSummary(target);
    }

    @Transactional
    public AdminUserSummary updateStatus(UUID actorId,
                                         UUID targetUserId,
                                         UserStatus newStatus,
                                         Instant suspendedUntil,
                                         String rawReason) {
        if (newStatus == null) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Trạng thái không hợp lệ");
        }
        String reason = AdminAuditService.requireReason(rawReason, "Vui lòng nhập lý do khóa/mở khóa (tối thiểu 5 ký tự)");

        if (actorId.equals(targetUserId) && newStatus == UserStatus.SUSPENDED) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Không thể tự khóa tài khoản của chính mình");
        }

        AdminUserSummary result = applyStatusUpdateTx(actorId, targetUserId, newStatus, suspendedUntil, reason);

        Runnable postCommit = () -> {
            userAccessGuard.evict(targetUserId);
            if (newStatus == UserStatus.SUSPENDED) {
                roomPresenceService.kickUserEverywhere(targetUserId, "Tài khoản đã bị khóa: " + reason);
                gameSessionService.kickUserEverywhere(targetUserId, "Tài khoản đã bị khóa: " + reason);
                caroGameService.kickUserEverywhere(targetUserId, "Tài khoản đã bị khóa: " + reason);
            }
        };
        if (TransactionSynchronizationManager.isSynchronizationActive()) {
            TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
                @Override
                public void afterCommit() {
                    postCommit.run();
                }
            });
        } else {
            postCommit.run();
        }
        return result;
    }

    private AdminUserSummary applyStatusUpdateTx(UUID actorId,
                                                 UUID targetUserId,
                                                 UserStatus newStatus,
                                                 Instant suspendedUntil,
                                                 String reason) {
        UserEntity target = userRepository.findByIdForUpdate(targetUserId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Không tìm thấy người dùng"));
        UserStatus previous = target.getStatus();

        if (newStatus == UserStatus.SUSPENDED && target.getRole() == UserRole.ADMIN) {
            long activeAdmins = userRepository.countByRoleAndStatus(UserRole.ADMIN, UserStatus.ACTIVE);
            if (activeAdmins <= 1) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Không thể khóa quản trị viên hoạt động cuối cùng");
            }
        }

        if (newStatus == UserStatus.SUSPENDED) {
            if (suspendedUntil != null && !suspendedUntil.isAfter(Instant.now())) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Thời gian mở khóa phải ở tương lai");
            }
            target.setStatus(UserStatus.SUSPENDED);
            target.setSuspendedUntil(suspendedUntil);
            target.setSuspensionReason(reason);
        } else {
            target.setStatus(UserStatus.ACTIVE);
            target.setSuspendedUntil(null);
            target.setSuspensionReason(null);
        }
        target.setTokenVersion(target.getTokenVersion() + 1);
        target = userRepository.save(target);

        Map<String, Object> meta = new HashMap<>();
        meta.put("from", previous.name());
        meta.put("to", newStatus.name());
        meta.put("email", target.getEmail());
        if (suspendedUntil != null) {
            meta.put("suspendedUntil", suspendedUntil.toString());
        }
        auditService.record(actorId,
                newStatus == UserStatus.SUSPENDED ? "USER_SUSPENDED" : "USER_UNSUSPENDED",
                "USER", targetUserId.toString(), reason, meta);
        return buildSingleSummary(target);
    }

    @Transactional
    public AdminUserSummary updateProfile(UUID actorId, UUID targetUserId, String displayName, String bio, String rawReason) {
        String reason = AdminAuditService.requireReason(rawReason, "Vui lòng nhập lý do chỉnh sửa hồ sơ (tối thiểu 5 ký tự)");
        UserEntity target = userRepository.findByIdForUpdate(targetUserId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Không tìm thấy người dùng"));
        Map<String, Object> meta = new HashMap<>();
        if (displayName != null) {
            String trimmed = displayName.trim();
            if (trimmed.length() < 2 || trimmed.length() > 50) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Tên hiển thị cần từ 2 đến 50 ký tự");
            }
            meta.put("oldDisplayName", target.getDisplayName());
            meta.put("newDisplayName", trimmed);
            target.setDisplayName(trimmed);
        }
        if (bio != null) {
            String trimmedBio = bio.trim();
            if (trimmedBio.length() > 200) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Tiểu sử tối đa 200 ký tự");
            }
            meta.put("oldBio", target.getBio() == null ? "" : target.getBio());
            meta.put("newBio", trimmedBio);
            target.setBio(trimmedBio);
        }
        target = userRepository.save(target);
        auditService.record(actorId, "USER_PROFILE_MODERATED", "USER", targetUserId.toString(), reason, meta);
        return buildSingleSummary(target);
    }

    @Transactional
    public AdminUserSummary adjustGamification(UUID actorId, UUID targetUserId, int deltaCoins, int deltaXp, String rawReason) {
        if (deltaCoins == 0 && deltaXp == 0) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Cần thay đổi ít nhất Xu hoặc XP");
        }
        String reason = AdminAuditService.requireReason(rawReason, "Vui lòng nhập lý do điều chỉnh điểm (tối thiểu 5 ký tự)");
        UserEntity target = userRepository.findByIdForUpdate(targetUserId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Không tìm thấy người dùng"));
        GamificationProfileEntity gp = gamificationProfileRepository.findByUserId(targetUserId).orElseGet(() -> {
            GamificationProfileEntity created = new GamificationProfileEntity();
            created.setUser(target);
            return created;
        });

        int oldCoins = gp.getFocusCoins();
        int oldXp = gp.getTotalXp();
        long nextCoins = (long) oldCoins + deltaCoins;
        long nextXp = (long) oldXp + deltaXp;
        if (nextCoins < 0) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Số dư Xu sau điều chỉnh không thể nhỏ hơn 0");
        }
        if (nextXp < 0) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Tổng XP sau điều chỉnh không thể nhỏ hơn 0");
        }
        gp.setFocusCoins((int) Math.min(nextCoins, Integer.MAX_VALUE));
        gp.setTotalXp((int) Math.min(nextXp, Integer.MAX_VALUE));
        gamificationProfileRepository.save(gp);

        auditService.record(actorId, "USER_GAMIFICATION_ADJUSTED", "USER", targetUserId.toString(), reason,
                Map.of("oldCoins", oldCoins, "newCoins", gp.getFocusCoins(),
                        "oldXp", oldXp, "newXp", gp.getTotalXp(),
                        "deltaCoins", deltaCoins, "deltaXp", deltaXp));
        return buildSingleSummary(target);
    }

    @Transactional
    public void grantCharacterItem(UUID actorId, UUID targetUserId, UUID itemId, String rawReason) {
        String reason = AdminAuditService.requireReason(rawReason, "Vui lòng nhập lý do cấp vật phẩm (tối thiểu 5 ký tự)");
        UserEntity target = userRepository.findById(targetUserId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Không tìm thấy người dùng"));
        CharacterItemEntity item = characterItemRepository.findById(itemId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Không tìm thấy vật phẩm"));
        if (userCharacterItemRepository.existsByUserIdAndItemId(targetUserId, itemId)) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Người dùng đã sở hữu vật phẩm này");
        }
        UserCharacterItemEntity ownership = new UserCharacterItemEntity();
        ownership.setUser(target);
        ownership.setItem(item);
        ownership.setSource(ItemUnlockSource.ADMIN_GRANT);
        userCharacterItemRepository.save(ownership);

        auditService.record(actorId, "USER_ITEM_GRANTED", "USER", targetUserId.toString(), reason,
                Map.of("itemId", itemId.toString(), "itemCode", item.getCode(), "itemName", item.getName()));
    }

    @Transactional
    public void revokeCharacterItem(UUID actorId, UUID targetUserId, UUID itemId, String rawReason) {
        String reason = AdminAuditService.requireReason(rawReason, "Vui lòng nhập lý do thu hồi vật phẩm (tối thiểu 5 ký tự)");
        UserCharacterItemEntity existing = userCharacterItemRepository.findByUserIdAndItemId(targetUserId, itemId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Người dùng chưa sở hữu vật phẩm này"));
        String code = existing.getItem().getCode();
        String name = existing.getItem().getName();
        userCharacterItemRepository.delete(existing);

        auditService.record(actorId, "USER_ITEM_REVOKED", "USER", targetUserId.toString(), reason,
                Map.of("itemId", itemId.toString(), "itemCode", code, "itemName", name));
    }

    @Transactional
    public void grantBadge(UUID actorId, UUID targetUserId, UUID badgeId, String rawReason) {
        String reason = AdminAuditService.requireReason(rawReason, "Vui lòng nhập lý do cấp huy hiệu (tối thiểu 5 ký tự)");
        UserEntity target = userRepository.findById(targetUserId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Không tìm thấy người dùng"));
        BadgeEntity badge = badgeRepository.findById(badgeId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Không tìm thấy huy hiệu"));
        if (userBadgeRepository.findByUserIdAndBadgeId(targetUserId, badgeId).isPresent()) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Người dùng đã có huy hiệu này");
        }
        UserBadgeEntity ub = new UserBadgeEntity();
        ub.setUser(target);
        ub.setBadge(badge);
        userBadgeRepository.save(ub);

        auditService.record(actorId, "USER_BADGE_GRANTED", "USER", targetUserId.toString(), reason,
                Map.of("badgeId", badgeId.toString(), "badgeCode", badge.getCode(), "badgeName", badge.getName()));
    }

    @Transactional
    public void revokeBadge(UUID actorId, UUID targetUserId, UUID badgeId, String rawReason) {
        String reason = AdminAuditService.requireReason(rawReason, "Vui lòng nhập lý do thu hồi huy hiệu (tối thiểu 5 ký tự)");
        UserBadgeEntity existing = userBadgeRepository.findByUserIdAndBadgeId(targetUserId, badgeId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Người dùng chưa có huy hiệu này"));
        String code = existing.getBadge().getCode();
        String name = existing.getBadge().getName();
        userBadgeRepository.delete(existing);

        auditService.record(actorId, "USER_BADGE_REVOKED", "USER", targetUserId.toString(), reason,
                Map.of("badgeId", badgeId.toString(), "badgeCode", code, "badgeName", name));
    }

    private AdminUserSummary buildSingleSummary(UserEntity u) {
        GamificationProfileEntity gp = gamificationProfileRepository.findByUserId(u.getId()).orElse(null);
        int totalXp = gp == null ? 0 : gp.getTotalXp();
        int level = GamificationCalculator.calculateLevel(totalXp);
        long totalMinutes = studySessionRepository.sumDurationMinutes(u.getId(), StudySessionStatus.COMPLETED);
        long completedSessions = studySessionRepository.countByUserIdAndStatus(u.getId(), StudySessionStatus.COMPLETED);
        long privateRooms = roomRepository.countByOwnerIdAndVisibilityAndActiveTrue(u.getId(), RoomVisibility.PRIVATE);
        return new AdminUserSummary(
                u.getId(),
                u.getEmail(),
                u.getDisplayName(),
                u.getAvatarKey(),
                u.getRole(),
                u.getStatus(),
                u.getSuspendedUntil(),
                u.getSuspensionReason(),
                totalXp,
                level,
                gp == null ? 0 : gp.getFocusCoins(),
                gp == null ? 0 : gp.getCurrentStreak(),
                totalMinutes,
                completedSessions,
                privateRooms,
                u.getCreatedAt()
        );
    }
}
