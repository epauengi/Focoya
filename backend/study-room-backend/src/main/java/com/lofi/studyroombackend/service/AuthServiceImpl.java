package com.lofi.studyroombackend.service;

import com.lofi.studyroombackend.dto.request.LoginRequest;
import com.lofi.studyroombackend.dto.request.RefreshTokenRequest;
import com.lofi.studyroombackend.dto.request.RegisterRequest;
import com.lofi.studyroombackend.dto.response.AuthResponse;
import com.lofi.studyroombackend.dto.response.UserResponse;
import com.lofi.studyroombackend.entity.GamificationProfileEntity;
import com.lofi.studyroombackend.entity.UserEntity;
import com.lofi.studyroombackend.entity.enums.UserStatus;
import com.lofi.studyroombackend.repository.GamificationProfileRepository;
import com.lofi.studyroombackend.repository.UserRepository;
import com.lofi.studyroombackend.security.JwtTokenProvider;
import io.jsonwebtoken.Claims;
import io.jsonwebtoken.JwtException;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.time.Instant;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.Optional;
import java.util.UUID;

@Service
public class AuthServiceImpl implements AuthService {

    // Sai email hay sai mật khẩu đều báo CÙNG 1 câu, để kẻ gian không dò được email nào đã đăng ký.
    private static final String WRONG_LOGIN_MESSAGE = "Email hoặc mật khẩu không đúng";
    private static final String WRONG_REFRESH_MESSAGE = "Refresh token không hợp lệ hoặc đã hết hạn, vui lòng đăng nhập lại";

    static final int STARTER_WELCOME_COINS = 20_000;

    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;
    private final JwtTokenProvider jwtTokenProvider;
    private final GamificationProfileRepository gamificationProfileRepository;

    @Autowired
    public AuthServiceImpl(UserRepository userRepository,
                           PasswordEncoder passwordEncoder,
                           JwtTokenProvider jwtTokenProvider,
                           GamificationProfileRepository gamificationProfileRepository) {
        this.userRepository = userRepository;
        this.passwordEncoder = passwordEncoder;
        this.jwtTokenProvider = jwtTokenProvider;
        this.gamificationProfileRepository = gamificationProfileRepository;
    }

    public AuthServiceImpl(UserRepository userRepository,
                           PasswordEncoder passwordEncoder,
                           JwtTokenProvider jwtTokenProvider) {
        this(userRepository, passwordEncoder, jwtTokenProvider, null);
    }

    @Override
    @Transactional
    public AuthResponse register(RegisterRequest request) {
        // Chuẩn hóa email: bỏ khoảng trắng, viết thường. "Tho@Gmail.com " và "tho@gmail.com" là 1 người.
        String email = request.getEmail().trim().toLowerCase();

        // 1. Email đã có người dùng -> 409 Conflict.
        if (userRepository.existsByEmail(email)) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Email đã được sử dụng");
        }

        // 2. Tạo user mới. Mật khẩu chỉ lưu dạng hash BCrypt.
        UserEntity user = new UserEntity();
        user.setEmail(email);
        user.setPasswordHash(passwordEncoder.encode(request.getPassword()));
        user.setDisplayName(request.getDisplayName().trim());
        // role không set -> dùng mặc định USER trong entity.

        // 3. Lưu vào DB. Sau dòng này user mới có id (DB/Hibernate sinh UUID).
        user = userRepository.save(user);

        // 4. Tặng quà tân thủ 20.000 Xu Tập Trung trong cùng transaction tạo tài khoản.
        if (gamificationProfileRepository != null) {
            GamificationProfileEntity starterProfile = new GamificationProfileEntity();
            starterProfile.setUser(user);
            starterProfile.setFocusCoins(STARTER_WELCOME_COINS);
            gamificationProfileRepository.save(starterProfile);
        }

        // 5. Đăng ký xong coi như đăng nhập luôn: trả về 2 token + thông tin user.
        return createAuthResponse(user);
    }

    @Override
    public AuthResponse login(LoginRequest request) {
        String email = request.getEmail().trim().toLowerCase();

        // 1. Tìm user theo email. Không có -> 401.
        Optional<UserEntity> found = userRepository.findByEmail(email);
        if (found.isEmpty()) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, WRONG_LOGIN_MESSAGE);
        }
        UserEntity user = found.get();

        // 2. So mật khẩu: matches() lấy salt trong hash, hash lại mật khẩu vừa nhập rồi so sánh.
        //    KHÔNG dùng encode() rồi equals(): mỗi lần encode ra chuỗi khác nhau (salt mới).
        if (!passwordEncoder.matches(request.getPassword(), user.getPasswordHash())) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, WRONG_LOGIN_MESSAGE);
        }

        // 3. Kiểm tra trạng thái khóa tài khoản (tự mở khóa nếu đã hết hạn tạm khóa).
        ensureNotSuspended(user);

        // 4. Đúng -> trả về 2 token + thông tin user.
        return createAuthResponse(user);
    }

    @Override
    public AuthResponse refresh(RefreshTokenRequest request) {
        // 1. Đọc refresh token. Sai chữ ký / hết hạn (quá 7 ngày) -> 401, FE phải cho đăng nhập lại.
        Claims claims;
        try {
            claims = jwtTokenProvider.parseToken(request.getRefreshToken());
        } catch (JwtException | IllegalArgumentException e) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, WRONG_REFRESH_MESSAGE);
        }

        // 2. Phải đúng là REFRESH token. Đưa access token vào đây -> từ chối.
        if (!JwtTokenProvider.TYPE_REFRESH.equals(claims.get("type"))) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, WRONG_REFRESH_MESSAGE);
        }

        // 3. Lấy user mới nhất từ DB (role/email/status/tokenVersion có thể đã đổi). User đã bị xóa -> 401.
        UUID userId = UUID.fromString(claims.getSubject());
        Optional<UserEntity> found = userRepository.findById(userId);
        if (found.isEmpty()) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, WRONG_REFRESH_MESSAGE);
        }
        UserEntity user = found.get();
        Integer verClaim = claims.get("ver", Integer.class);
        if (verClaim != null && verClaim != user.getTokenVersion()) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, WRONG_REFRESH_MESSAGE);
        }
        ensureNotSuspended(user);

        // 4. Cấp cặp token mới (access mới 30 phút + refresh mới 7 ngày).
        return createAuthResponse(user);
    }

    private void ensureNotSuspended(UserEntity user) {
        Instant now = Instant.now();
        if (user.getStatus() == UserStatus.SUSPENDED) {
            if (user.getSuspendedUntil() != null && !user.getSuspendedUntil().isAfter(now)) {
                user.setStatus(UserStatus.ACTIVE);
                user.setSuspendedUntil(null);
                user.setSuspensionReason(null);
                userRepository.save(user);
                return;
            }
            String reason = (user.getSuspensionReason() == null || user.getSuspensionReason().isBlank())
                    ? "Vi phạm quy định cộng đồng"
                    : user.getSuspensionReason().trim();
            String untilText = user.getSuspendedUntil() == null
                    ? "vĩnh viễn"
                    : "đến " + DateTimeFormatter.ofPattern("HH:mm dd/MM/yyyy")
                            .withZone(ZoneId.of("Asia/Ho_Chi_Minh"))
                            .format(user.getSuspendedUntil());
            throw new ResponseStatusException(
                    HttpStatus.FORBIDDEN,
                    "Tài khoản đang bị tạm khóa (" + untilText + "). Lý do: " + reason);
        }
    }

    // Dùng chung cho register, login, refresh.
    private AuthResponse createAuthResponse(UserEntity user) {
        String accessToken = jwtTokenProvider.generateAccessToken(user);
        String refreshToken = jwtTokenProvider.generateRefreshToken(user);
        return new AuthResponse(accessToken, refreshToken, new UserResponse(user));
    }
}
