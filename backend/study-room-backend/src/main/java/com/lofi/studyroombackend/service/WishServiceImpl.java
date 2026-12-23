package com.lofi.studyroombackend.service;

import com.lofi.studyroombackend.dto.request.CreateWishRequest;
import com.lofi.studyroombackend.dto.response.WishListResponse;
import com.lofi.studyroombackend.dto.response.WishResponse;
import com.lofi.studyroombackend.entity.UserEntity;
import com.lofi.studyroombackend.entity.WishBlessingEntity;
import com.lofi.studyroombackend.entity.WishEntity;
import com.lofi.studyroombackend.entity.enums.WishCategory;
import com.lofi.studyroombackend.repository.UserRepository;
import com.lofi.studyroombackend.repository.WishBlessingRepository;
import com.lofi.studyroombackend.repository.WishRepository;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.time.Instant;
import java.util.List;
import java.util.Locale;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.regex.Pattern;

@Service
public class WishServiceImpl implements WishService {

    static final int MAX_ACTIVE_WISHES = 5;
    static final Set<String> ALLOWED_PAPER_COLORS = Set.of("cream", "sakura", "sky", "sage", "amber");
    static final Set<String> ALLOWED_INK_COLORS = Set.of("ink", "cobalt", "crimson", "forest", "sepia");
    private static final Pattern REPEATED_CHAR_PATTERN = Pattern.compile("(.)\\1{4,}");
    private static final Pattern KEYBOARD_MASH_PATTERN = Pattern.compile("(?i)(asdf|qwer|zxcv|hjkl|12345|abcde)");
    private static final Set<String> TRIVIAL_WORDS = Set.of(
            "test", "testing", "abc", "xyz", "alo", "hi", "hello", "ok", "oke", "haha", "hihi", "hehe", "spam", "asdf");

    private final WishRepository wishRepository;
    private final WishBlessingRepository wishBlessingRepository;
    private final UserRepository userRepository;

    public WishServiceImpl(WishRepository wishRepository,
                           WishBlessingRepository wishBlessingRepository,
                           UserRepository userRepository) {
        this.wishRepository = wishRepository;
        this.wishBlessingRepository = wishBlessingRepository;
        this.userRepository = userRepository;
    }

    @Override
    @Transactional(readOnly = true)
    public WishListResponse listWishes(UUID currentUserId, String filter, WishCategory category, String sort) {
        String normalizedFilter = filter == null ? "all" : filter.trim().toLowerCase(Locale.ROOT);
        String normalizedSort = sort == null ? "recent" : sort.trim().toLowerCase(Locale.ROOT);

        List<WishEntity> raw;
        if ("mine".equals(normalizedFilter)) {
            raw = wishRepository.findByUserIdWithUserOrderByCreatedAtDesc(currentUserId);
        } else if ("popular".equals(normalizedSort)) {
            raw = wishRepository.findAllWithUserOrderByPopular();
        } else {
            raw = wishRepository.findAllWithUserOrderByCreatedAtDesc();
        }

        Set<UUID> blessedIds = wishBlessingRepository.findBlessedWishIdsByUserId(currentUserId);
        boolean wantRejected = "rejected".equals(normalizedFilter);

        List<WishResponse> wishes = raw.stream()
                .filter(w -> wantRejected ? w.isRejected() : !w.isRejected())
                .filter(w -> !"fulfilled".equals(normalizedFilter) || w.isFulfilled())
                .filter(w -> category == null || w.getCategory() == category)
                .limit(80)
                .map(w -> toResponse(w, currentUserId, blessedIds.contains(w.getId())))
                .toList();

        long myActiveCount = wishRepository.countByUserIdAndIsFulfilledFalseAndIsRejectedFalse(currentUserId);
        return new WishListResponse(wishes, myActiveCount, MAX_ACTIVE_WISHES);
    }

    @Override
    @Transactional
    public WishResponse createWish(UUID currentUserId, CreateWishRequest request) {
        UserEntity user = userRepository.findByIdForUpdate(currentUserId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Tài khoản không còn tồn tại"));

        String content = request.getContent() == null ? "" : request.getContent().trim();
        if (content.length() < 2 || content.length() > 140) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Điều ước cần từ 2 đến 140 ký tự");
        }

        String rejectionReason = detectNonsenseReason(content);
        if (rejectionReason == null) {
            long activeCount = wishRepository.countByUserIdAndIsFulfilledFalseAndIsRejectedFalse(currentUserId);
            if (activeCount >= MAX_ACTIVE_WISHES) {
                throw new ResponseStatusException(
                        HttpStatus.CONFLICT,
                        "Bạn đang treo tối đa " + MAX_ACTIVE_WISHES + " điều ước. Hãy đánh dấu hoàn thành hoặc gỡ bớt 1 thẻ trước nhé.");
            }
        }

        String paperColor = normalizeChoice(request.getPaperColor(), ALLOWED_PAPER_COLORS, "cream");
        String inkColor = normalizeChoice(request.getInkColor(), ALLOWED_INK_COLORS, "ink");
        WishCategory category = request.getCategory() != null ? request.getCategory() : WishCategory.EXAM;

        WishEntity wish = new WishEntity();
        wish.setUser(user);
        wish.setContent(content);
        wish.setCategory(category);
        wish.setPaperColor(paperColor);
        wish.setInkColor(inkColor);
        wish.setAnonymous(request.isAnonymous());
        wish.setRejected(rejectionReason != null);
        wish.setRejectionReason(rejectionReason);
        wish = wishRepository.save(wish);

        return toResponse(wish, currentUserId, false);
    }

    static String detectNonsenseReason(String content) {
        String normalized = content.trim();
        long letterCount = normalized.codePoints().filter(Character::isLetter).count();
        if (letterCount < 4) {
            return "Không có đủ chữ cái có nghĩa (chỉ chứa số hoặc ký tự đặc biệt).";
        }
        String lower = normalized.toLowerCase(Locale.ROOT);
        if (TRIVIAL_WORDS.contains(lower) || normalized.length() < 6) {
            return "Nội dung quá ngắn hoặc chỉ mang tính thử nghiệm, chưa thành một điều ước rõ ràng.";
        }
        if (REPEATED_CHAR_PATTERN.matcher(lower).find()) {
            return "Chứa chuỗi ký tự lặp vô nghĩa (spam ký tự).";
        }
        if (KEYBOARD_MASH_PATTERN.matcher(lower).find()) {
            return "Nội dung gõ bừa bàn phím, không có ý nghĩa.";
        }
        String[] words = lower.split("\\s+");
        if (words.length < 2) {
            return "Điều ước cần ít nhất 2 từ có nghĩa thay vì một chuỗi liền không dấu cách.";
        }
        return null;
    }

    @Override
    @Transactional
    public WishResponse toggleBless(UUID currentUserId, UUID wishId) {
        UserEntity user = userRepository.findById(currentUserId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Tài khoản không còn tồn tại"));
        WishEntity wish = wishRepository.findById(wishId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Không tìm thấy thẻ điều ước"));

        Optional<WishBlessingEntity> existing = wishBlessingRepository.findByWishIdAndUserId(wishId, currentUserId);
        boolean blessedByMe;
        if (existing.isPresent()) {
            wishBlessingRepository.delete(existing.get());
            wish.setBlessingCount(Math.max(0, wish.getBlessingCount() - 1));
            blessedByMe = false;
        } else {
            WishBlessingEntity blessing = new WishBlessingEntity();
            blessing.setWish(wish);
            blessing.setUser(user);
            wishBlessingRepository.save(blessing);
            wish.setBlessingCount(wish.getBlessingCount() + 1);
            blessedByMe = true;
        }
        wish = wishRepository.save(wish);
        return toResponse(wish, currentUserId, blessedByMe);
    }

    @Override
    @Transactional
    public WishResponse toggleFulfill(UUID currentUserId, UUID wishId) {
        WishEntity wish = wishRepository.findById(wishId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Không tìm thấy thẻ điều ước"));
        if (wish.getUser() == null || !wish.getUser().getId().equals(currentUserId)) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Chỉ chủ thẻ mới được cập nhật trạng thái điều ước");
        }
        boolean nextFulfilled = !wish.isFulfilled();
        wish.setFulfilled(nextFulfilled);
        wish.setFulfilledAt(nextFulfilled ? Instant.now() : null);
        wish = wishRepository.save(wish);
        boolean blessedByMe = wishBlessingRepository.findByWishIdAndUserId(wishId, currentUserId).isPresent();
        return toResponse(wish, currentUserId, blessedByMe);
    }

    @Override
    @Transactional
    public void deleteWish(UUID currentUserId, UUID wishId) {
        WishEntity wish = wishRepository.findById(wishId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Không tìm thấy thẻ điều ước"));
        if (wish.getUser() == null || !wish.getUser().getId().equals(currentUserId)) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Chỉ chủ thẻ mới được gỡ điều ước này");
        }
        wishRepository.delete(wish);
    }

    private WishResponse toResponse(WishEntity wish, UUID currentUserId, boolean blessedByMe) {
        boolean mine = wish.getUser() != null && wish.getUser().getId().equals(currentUserId);
        // Bảo mật: khi treo ẩn danh, không trả authorName hay authorAvatarKey ra JSON công khai.
        String authorName = null;
        String authorAvatarKey = null;
        if (!wish.isAnonymous()) {
            if (wish.getUser() != null) {
                authorName = wish.getUser().getDisplayName();
                authorAvatarKey = wish.getUser().getAvatarKey();
            } else {
                authorName = "Bạn học Focoya";
            }
        }
        return new WishResponse(
                wish.getId(),
                wish.getContent(),
                wish.getCategory(),
                wish.getPaperColor(),
                wish.getInkColor(),
                wish.isAnonymous(),
                wish.isFulfilled(),
                wish.getFulfilledAt(),
                wish.getBlessingCount(),
                blessedByMe,
                mine,
                wish.isRejected(),
                wish.getRejectionReason(),
                authorName,
                authorAvatarKey,
                wish.getCreatedAt()
        );
    }

    private static String normalizeChoice(String raw, Set<String> allowed, String fallback) {
        if (raw == null || raw.isBlank()) return fallback;
        String trimmed = raw.trim().toLowerCase(Locale.ROOT);
        return allowed.contains(trimmed) ? trimmed : fallback;
    }
}
