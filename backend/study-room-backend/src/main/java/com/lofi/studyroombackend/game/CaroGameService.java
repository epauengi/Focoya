package com.lofi.studyroombackend.game;

import com.fasterxml.jackson.databind.DeserializationFeature;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.lofi.studyroombackend.entity.UserEntity;
import com.lofi.studyroombackend.game.CaroRoomRegistry.CaroRoom;
import com.lofi.studyroombackend.game.CaroRoomRegistry.ChatDedupKey;
import com.lofi.studyroombackend.game.CaroRoomRegistry.Participant;
import com.lofi.studyroombackend.game.CaroRoomRegistry.SeatState;
import com.lofi.studyroombackend.game.CaroRoomRegistry.SessionBinding;
import com.lofi.studyroombackend.game.dto.CaroChatEvent;
import com.lofi.studyroombackend.game.dto.CaroChatMessage;
import com.lofi.studyroombackend.game.dto.CaroErrorEvent;
import com.lofi.studyroombackend.game.dto.CaroLastMove;
import com.lofi.studyroombackend.game.dto.CaroRoomSummaryResponse;
import com.lofi.studyroombackend.game.dto.CaroStateEvent;
import com.lofi.studyroombackend.game.dto.CreateCaroRoomRequest;
import com.lofi.studyroombackend.realtime.StompSecurityInterceptor;
import com.lofi.studyroombackend.repository.UserRepository;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.context.event.EventListener;
import org.springframework.http.HttpStatus;
import org.springframework.messaging.simp.SimpMessageHeaderAccessor;
import org.springframework.messaging.simp.SimpMessageType;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.scheduling.TaskScheduler;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.web.socket.messaging.SessionDisconnectEvent;

import java.io.IOException;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayDeque;
import java.util.Deque;
import java.util.List;
import java.util.Locale;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.ScheduledFuture;
import java.util.regex.Pattern;

@Service
public class CaroGameService {
    public static final Set<Integer> ALLOWED_TURN_SECONDS = Set.of(15, 30, 45, 60);
    public static final Duration DISCONNECT_GRACE_PERIOD = Duration.ofSeconds(15);
    public static final Duration PRUNE_INTERVAL = Duration.ofSeconds(60);
    public static final int MAX_CHAT_CODEPOINTS = 200;
    public static final int MAX_RAW_PAYLOAD_BYTES = 4096;

    private static final String USER_GAME_QUEUE = "/queue/game";
    private static final Pattern INVITE_CODE_PATTERN = Pattern.compile("^[A-Za-z0-9]{6}$");
    private static final Pattern UUID_PATTERN = Pattern.compile(
            "^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$");
    private static final ObjectMapper STRICT_MAPPER = new ObjectMapper()
            .configure(DeserializationFeature.FAIL_ON_TRAILING_TOKENS, true);

    private final CaroRoomRegistry registry;
    private final CaroRulesEngine rulesEngine;
    private final UserRepository userRepository;
    private final StompSecurityInterceptor security;
    private final SimpMessagingTemplate messaging;
    private final TaskScheduler turnScheduler;

    @Autowired(required = false)
    private com.lofi.studyroombackend.game.engine.GameMaintenanceService maintenanceService;

    public CaroGameService(CaroRoomRegistry registry,
                           CaroRulesEngine rulesEngine,
                           UserRepository userRepository,
                           StompSecurityInterceptor security,
                           SimpMessagingTemplate messaging) {
        this(registry, rulesEngine, userRepository, security, messaging, null);
    }

    @Autowired
    public CaroGameService(CaroRoomRegistry registry,
                           CaroRulesEngine rulesEngine,
                           UserRepository userRepository,
                           StompSecurityInterceptor security,
                           SimpMessagingTemplate messaging,
                           @Qualifier("gameTurnScheduler") ObjectProvider<TaskScheduler> schedulerProvider) {
        this.registry = registry;
        this.rulesEngine = rulesEngine;
        this.userRepository = userRepository;
        this.security = security;
        this.messaging = messaging;
        this.turnScheduler = schedulerProvider == null ? null : schedulerProvider.getIfAvailable();
        if (this.turnScheduler != null) {
            this.turnScheduler.scheduleAtFixedRate(registry::pruneIdleRooms, PRUNE_INTERVAL);
        }
    }

    // -------------------------------------------------------------------------
    // REST Lobby APIs
    // -------------------------------------------------------------------------

    public List<CaroRoomSummaryResponse> listPublicRooms(UUID currentUserId) {
        return registry.listPublicRooms().stream()
                .map(room -> {
                    room.lock().lock();
                    try {
                        if (room.isClosed()) {
                            return null;
                        }
                        boolean showCode = "PUBLIC".equals(room.visibility())
                                || (currentUserId != null && currentUserId.equals(room.hostUserId()));
                        return room.toSummary(showCode);
                    } finally {
                        room.lock().unlock();
                    }
                })
                .filter(Objects::nonNull)
                .toList();
    }

    public synchronized CaroRoomSummaryResponse createRoom(CreateCaroRoomRequest request, UUID userId) {
        if (userId == null) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Bạn chưa đăng nhập");
        }
        if (maintenanceService != null && maintenanceService.isDisabled("caro")) {
            String reason = maintenanceService.getReason("caro").orElse("Đang bảo trì tạm thời.");
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE,
                    "Trò chơi Cờ Caro đang bảo trì: " + reason);
        }
        UserEntity user = userRepository.findById(userId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Tài khoản không còn tồn tại"));

        String name = request.getName() == null ? "" : request.getName().trim();
        if (name.isEmpty() || name.length() > 60) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Tên bàn cần từ 1 đến 60 ký tự");
        }

        String visibility = request.getVisibility() == null ? "PUBLIC" : request.getVisibility().trim().toUpperCase(Locale.ROOT);
        if (!"PUBLIC".equals(visibility) && !"PRIVATE".equals(visibility)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Chế độ phòng không hợp lệ");
        }

        CaroRule rule;
        try {
            String rawRule = request.getRule() == null ? "VN_BLOCK_TWO_ENDS" : request.getRule().trim().toUpperCase(Locale.ROOT);
            rule = CaroRule.valueOf(rawRule);
        } catch (IllegalArgumentException ex) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Luật chơi không hợp lệ");
        }

        int turnSeconds = request.getTurnSeconds() == null ? 30 : request.getTurnSeconds();
        if (!ALLOWED_TURN_SECONDS.contains(turnSeconds)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Thời gian mỗi lượt phải là 15, 30, 45 hoặc 60 giây");
        }

        if (registry.countHostedRooms(userId) >= CaroRoomRegistry.MAX_ROOMS_PER_HOST) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "Bạn chỉ được tạo tối đa " + CaroRoomRegistry.MAX_ROOMS_PER_HOST + " bàn đang mở");
        }

        CaroRoom room = registry.createRoom(name, visibility, rule, turnSeconds, userId, user.getDisplayName());
        if (room == null) {
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "Hệ thống bàn chơi đang quá tải, vui lòng thử lại sau");
        }
        return room.toSummary(true);
    }

    public CaroRoomSummaryResponse getRoom(UUID roomId, UUID currentUserId) {
        CaroRoom room = requireActiveRoom(roomId);
        room.lock().lock();
        try {
            boolean isHost = currentUserId != null && currentUserId.equals(room.hostUserId());
            boolean isParticipant = currentUserId != null && room.participants().containsKey(currentUserId);
            if ("PRIVATE".equals(room.visibility()) && !isHost && !isParticipant) {
                throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Đây là bàn riêng, hãy nhập mã bàn để tham gia");
            }
            boolean showCode = "PUBLIC".equals(room.visibility()) || isHost;
            return room.toSummary(showCode);
        } finally {
            room.lock().unlock();
        }
    }

    public CaroRoomSummaryResponse joinByInviteCode(String rawCode, UUID currentUserId) {
        if (currentUserId == null) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Bạn chưa đăng nhập");
        }
        if (rawCode == null) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Mã bàn phải gồm đúng 6 ký tự chữ hoặc số");
        }
        String trimmed = rawCode.trim();
        if (!INVITE_CODE_PATTERN.matcher(trimmed).matches()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Mã bàn phải gồm đúng 6 ký tự chữ hoặc số");
        }
        String code = trimmed.toUpperCase(Locale.ROOT);
        CaroRoom room = registry.findByInviteCode(code);
        if (room == null || room.isClosed()) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Mã bàn không tồn tại hoặc bàn đã đóng");
        }
        room.lock().lock();
        try {
            if (room.isClosed()) {
                throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Mã bàn không tồn tại hoặc bàn đã đóng");
            }
            boolean isHost = currentUserId.equals(room.hostUserId());
            boolean showCode = "PUBLIC".equals(room.visibility()) || isHost;
            return room.toSummary(showCode);
        } finally {
            room.lock().unlock();
        }
    }

    // -------------------------------------------------------------------------
    // STOMP Realtime Gameplay & Table Chat
    // -------------------------------------------------------------------------

    public void join(String sessionId, UUID userId, UUID roomId, String rawInviteCode) {
        if (sessionId == null || userId == null || roomId == null) {
            return;
        }
        if (!security.isActive(sessionId)) {
            sendError(userId, sessionId, roomId, null, "UNAUTHORIZED", "Phiên kết nối đã hết hạn.");
            return;
        }
        SessionBinding existingBinding = registry.getSessionBinding(sessionId);
        if (existingBinding != null && !existingBinding.roomId().equals(roomId)) {
            sendError(userId, sessionId, roomId, null, "ALREADY_IN_ROOM", "Bạn đang ở trong một bàn chơi khác.");
            return;
        }

        CaroRoom room = registry.getRoom(roomId);
        if (room == null || room.isClosed()) {
            sendError(userId, sessionId, roomId, null, "ROOM_NOT_FOUND", "Bàn chơi không tồn tại hoặc đã đóng.");
            return;
        }

        // Load profile outside the room lock so DB I/O never blocks match threads.
        UserEntity user = userRepository.findById(userId).orElse(null);
        if (user == null) {
            sendError(userId, sessionId, roomId, null, "USER_NOT_FOUND", "Tài khoản không còn tồn tại.");
            return;
        }

        String normalizedCode = rawInviteCode == null ? null : rawInviteCode.trim().toUpperCase(Locale.ROOT);
        if (normalizedCode != null && !normalizedCode.isEmpty() && !INVITE_CODE_PATTERN.matcher(normalizedCode).matches()) {
            sendError(userId, sessionId, roomId, null, "INVALID_INVITE_CODE", "Mã bàn phải gồm 6 ký tự chữ hoặc số.");
            return;
        }

        CaroStateEvent personalSnapshot;
        List<CaroChatMessage> chatSnapshot;
        CaroStateEvent publicSnapshot;

        room.lock().lock();
        try {
            if (room.isClosed()) {
                sendError(userId, sessionId, roomId, null, "ROOM_NOT_FOUND", "Bàn chơi không tồn tại hoặc đã đóng.");
                return;
            }
            boolean isHost = userId.equals(room.hostUserId());
            boolean alreadyParticipant = room.participants().containsKey(userId);
            if ("PRIVATE".equals(room.visibility()) && !isHost && !alreadyParticipant
                    && !room.inviteCode().equals(normalizedCode)) {
                sendError(userId, sessionId, roomId, null, "FORBIDDEN", "Bàn riêng yêu cầu mã bàn hợp lệ.");
                return;
            }

            if (!alreadyParticipant) {
                boolean hasFreeSeat = room.status() == CaroGameStatus.WAITING
                        && (room.playerX() == null || room.playerO() == null);
                if (!hasFreeSeat && room.spectators().size() >= CaroRoomRegistry.MAX_SPECTATORS) {
                    sendError(userId, sessionId, roomId, null, "ROOM_FULL", "Bàn chơi và khu vực khán giả đã đầy.");
                    return;
                }
            }

            Participant participant = room.participants().computeIfAbsent(
                    userId,
                    ignored -> new Participant(userId, user.getDisplayName(), user.getAvatarKey())
            );
            participant.updateProfile(user.getDisplayName(), user.getAvatarKey());
            boolean isNewSessionForParticipant = participant.sessions().add(sessionId);
            registry.bindSession(sessionId, roomId, userId);
            room.markJoined();

            SeatState existingSeat = room.seatOf(userId);
            if (existingSeat != null) {
                existingSeat.syncProfile(user.getDisplayName(), user.getAvatarKey());
                existingSeat.setConnected(true);
                CaroMark mark = room.markOf(userId);
                if (mark != null) {
                    room.cancelDisconnectTimer(mark);
                }
            } else if (!room.spectators().contains(userId)) {
                if (room.status() == CaroGameStatus.WAITING && room.playerX() == null) {
                    room.setPlayerX(new SeatState(userId, user.getDisplayName(), user.getAvatarKey(), true));
                } else if (room.status() == CaroGameStatus.WAITING && room.playerO() == null) {
                    room.setPlayerO(new SeatState(userId, user.getDisplayName(), user.getAvatarKey(), true));
                } else {
                    room.spectators().add(userId);
                }
            }

            if (isNewSessionForParticipant) {
                room.incrementRevision();
            }
            boolean showCode = "PUBLIC".equals(room.visibility()) || userId.equals(room.hostUserId());
            personalSnapshot = room.toStateEvent(showCode);
            chatSnapshot = List.copyOf(room.chatHistory());
            publicSnapshot = room.toStateEvent(false);
        } finally {
            room.lock().unlock();
        }

        sendToUserSession(userId, sessionId, personalSnapshot);
        sendToUserSession(userId, sessionId, CaroChatEvent.ChatHistoryEvent.of(roomId, chatSnapshot));
        broadcastState(roomId, publicSnapshot);
    }

    public void leave(String sessionId, UUID userId, UUID roomId) {
        if (sessionId == null || userId == null || roomId == null) {
            return;
        }
        SessionBinding binding = registry.unbindSession(sessionId);
        if (binding == null || !binding.roomId().equals(roomId)) {
            return;
        }
        CaroRoom room = registry.getRoom(roomId);
        if (room == null) {
            return;
        }

        CaroStateEvent broadcast = null;
        HostCodeSync hostCodeSync = null;

        room.lock().lock();
        try {
            if (room.isClosed()) {
                return;
            }
            Participant participant = room.participants().get(userId);
            if (participant != null) {
                participant.sessions().remove(sessionId);
                if (!participant.sessions().isEmpty()) {
                    return; // User still has another active tab in this room.
                }
                room.participants().remove(userId);
            }

            UUID previousHost = room.hostUserId();
            CaroMark mark = room.markOf(userId);
            if (mark != null) {
                room.cancelDisconnectTimer(mark);
                if (room.status() == CaroGameStatus.PLAYING) {
                    finishMatch(room, mark.opposite(), CaroWinReason.RESIGN, List.of());
                }
                room.setSeatFor(mark, null);
                resetReadyFlags(room);
                cleanupDisconnectedSeatsLocked(room);
            } else {
                room.spectators().remove(userId);
            }

            migrateHostIfNeeded(room, userId);
            if (room.participants().isEmpty() && room.hasEverJoined()) {
                registry.closeRoom(room);
                return;
            }
            room.incrementRevision();
            broadcast = room.toStateEvent(false);
            hostCodeSync = captureHostCodeSyncIfChangedLocked(room, previousHost);
        } finally {
            room.lock().unlock();
        }

        if (broadcast != null) {
            broadcastState(roomId, broadcast);
        }
        dispatchHostCodeSync(hostCodeSync);
    }

    @EventListener
    public void onDisconnect(SessionDisconnectEvent event) {
        String sessionId = event.getSessionId();
        SessionBinding binding = registry.unbindSession(sessionId);
        if (binding == null) {
            return;
        }
        CaroRoom room = registry.getRoom(binding.roomId());
        if (room == null) {
            return;
        }

        UUID userId = binding.userId();
        CaroStateEvent broadcast = null;
        HostCodeSync hostCodeSync = null;

        room.lock().lock();
        try {
            if (room.isClosed()) {
                return;
            }
            Participant participant = room.participants().get(userId);
            if (participant != null) {
                participant.sessions().remove(sessionId);
                if (!participant.sessions().isEmpty()) {
                    return; // Still connected in another tab.
                }
            }

            CaroMark mark = room.markOf(userId);
            if (room.status() == CaroGameStatus.PLAYING && mark != null) {
                SeatState seat = room.seatFor(mark);
                if (seat != null) {
                    seat.setConnected(false);
                    scheduleDisconnectForfeit(room, mark, userId);
                    room.incrementRevision();
                    broadcast = room.toStateEvent(false);
                }
            } else {
                room.participants().remove(userId);
                if (mark != null) {
                    room.setSeatFor(mark, null);
                    resetReadyFlags(room);
                } else {
                    room.spectators().remove(userId);
                }
                UUID previousHost = room.hostUserId();
                migrateHostIfNeeded(room, userId);
                if (room.participants().isEmpty()) {
                    room.setEmptySince(registry.clock().instant());
                }
                room.incrementRevision();
                broadcast = room.toStateEvent(false);
                hostCodeSync = captureHostCodeSyncIfChangedLocked(room, previousHost);
            }
        } finally {
            room.lock().unlock();
        }

        if (broadcast != null) {
            broadcastState(room.id(), broadcast);
        }
        dispatchHostCodeSync(hostCodeSync);
    }

    public void changeSeat(String sessionId, UUID userId, UUID roomId, String rawSeat) {
        CaroRoom room = requireJoinedRoom(sessionId, userId, roomId);
        if (room == null) return;

        String target = rawSeat == null ? "" : rawSeat.trim().toUpperCase(Locale.ROOT);
        if (!"X".equals(target) && !"O".equals(target) && !"SPECTATOR".equals(target)) {
            sendError(userId, sessionId, roomId, null, "INVALID_SEAT", "Vị trí ghế không hợp lệ.");
            return;
        }

        CaroStateEvent broadcast = null;
        room.lock().lock();
        try {
            if (room.isClosed()) {
                sendError(userId, sessionId, roomId, null, "ROOM_NOT_FOUND", "Bàn chơi đã đóng.");
                return;
            }
            if (room.status() == CaroGameStatus.PLAYING) {
                sendError(userId, sessionId, roomId, null, "MATCH_IN_PROGRESS", "Không thể đổi ghế khi ván đấu đang diễn ra.");
                return;
            }
            Participant participant = room.participants().get(userId);
            if (participant == null) {
                sendError(userId, sessionId, roomId, null, "NOT_JOINED", "Bạn chưa tham gia bàn chơi.");
                return;
            }

            CaroMark currentMark = room.markOf(userId);
            if ("SPECTATOR".equals(target)) {
                if (currentMark == null) return;
                if (room.spectators().size() >= CaroRoomRegistry.MAX_SPECTATORS) {
                    sendError(userId, sessionId, roomId, null, "SPECTATORS_FULL", "Khu vực khán giả đã đầy.");
                    return;
                }
                room.setSeatFor(currentMark, null);
                room.spectators().add(userId);
            } else {
                CaroMark desiredMark = CaroMark.valueOf(target);
                if (currentMark == desiredMark) return;
                if (room.seatFor(desiredMark) != null) {
                    sendError(userId, sessionId, roomId, null, "SEAT_TAKEN", "Ghế này đã có người ngồi.");
                    return;
                }
                if (currentMark != null) {
                    room.setSeatFor(currentMark, null);
                } else {
                    room.spectators().remove(userId);
                }
                room.setSeatFor(desiredMark, new SeatState(userId, participant.displayName(), participant.avatarKey(), true));
            }

            if (room.status() == CaroGameStatus.FINISHED) {
                room.setStatus(CaroGameStatus.WAITING);
                room.resetBoard();
            }
            resetReadyFlags(room);
            room.incrementRevision();
            broadcast = room.toStateEvent(false);
        } finally {
            room.lock().unlock();
        }

        if (broadcast != null) {
            broadcastState(roomId, broadcast);
        }
    }

    public void setReady(String sessionId, UUID userId, UUID roomId, boolean ready) {
        CaroRoom room = requireJoinedRoom(sessionId, userId, roomId);
        if (room == null) return;

        CaroStateEvent broadcast = null;
        room.lock().lock();
        try {
            if (room.isClosed()) {
                sendError(userId, sessionId, roomId, null, "ROOM_NOT_FOUND", "Bàn chơi đã đóng.");
                return;
            }
            if (room.status() != CaroGameStatus.WAITING) {
                sendError(userId, sessionId, roomId, null, "INVALID_PHASE", "Chỉ có thể sẵn sàng khi bàn đang chờ.");
                return;
            }
            SeatState seat = room.seatOf(userId);
            if (seat == null) {
                sendError(userId, sessionId, roomId, null, "NOT_SEATED", "Khán giả không thể bấm sẵn sàng.");
                return;
            }
            seat.setReady(ready);

            if (bothPlayersReady(room)) {
                startMatchLocked(room);
            } else {
                room.incrementRevision();
            }
            broadcast = room.toStateEvent(false);
        } finally {
            room.lock().unlock();
        }

        if (broadcast != null) {
            broadcastState(roomId, broadcast);
        }
    }

    public void makeMove(String sessionId, UUID userId, UUID roomId, int row, int col, UUID clientActionId) {
        CaroRoom room = requireJoinedRoom(sessionId, userId, roomId);
        if (room == null) return;

        String actionIdStr = clientActionId == null ? null : clientActionId.toString();
        CaroStateEvent broadcast = null;
        CaroStateEvent dedupReplay = null;
        HostCodeSync hostCodeSync = null;

        room.lock().lock();
        try {
            if (room.isClosed()) {
                sendError(userId, sessionId, roomId, actionIdStr, "ROOM_NOT_FOUND", "Bàn chơi đã đóng.");
                return;
            }
            if (clientActionId != null && room.hasSeenAction(clientActionId)) {
                boolean showCode = "PUBLIC".equals(room.visibility()) || userId.equals(room.hostUserId());
                dedupReplay = room.toStateEvent(showCode);
            } else {
                if (room.status() != CaroGameStatus.PLAYING) {
                    sendError(userId, sessionId, roomId, actionIdStr, "MATCH_NOT_PLAYING", "Ván đấu chưa bắt đầu hoặc đã kết thúc.");
                    return;
                }
                CaroMark mark = room.markOf(userId);
                if (mark == null) {
                    sendError(userId, sessionId, roomId, actionIdStr, "NOT_SEATED", "Bạn đang ở chế độ khán giả.");
                    return;
                }
                if (mark != room.currentTurn()) {
                    sendError(userId, sessionId, roomId, actionIdStr, "NOT_YOUR_TURN", "Chưa tới lượt của bạn.");
                    return;
                }
                if (!CaroRulesEngine.inBounds(row, col)) {
                    sendError(userId, sessionId, roomId, actionIdStr, "OUT_OF_BOUNDS", "Tọa độ nước đi không hợp lệ.");
                    return;
                }
                if (room.board()[row][col] != 0) {
                    sendError(userId, sessionId, roomId, actionIdStr, "CELL_OCCUPIED", "Ô này đã có quân cờ.");
                    return;
                }

                if (clientActionId != null) {
                    room.recordActionIfNew(clientActionId);
                }
                room.board()[row][col] = mark.value();
                room.incrementMoveCount();
                room.setLastMove(new CaroLastMove(row, col, mark, room.moveCount(), registry.clock().instant()));

                UUID previousHost = room.hostUserId();
                CaroRulesEngine.MoveEvaluation eval = rulesEngine.evaluateMove(
                        room.board(), row, col, mark, room.moveCount(), room.rule());
                if (eval.won()) {
                    finishMatch(room, mark, CaroWinReason.FIVE_IN_ROW, eval.winningLine());
                    cleanupDisconnectedSeatsLocked(room);
                } else if (eval.draw()) {
                    finishMatch(room, null, CaroWinReason.DRAW, List.of());
                    cleanupDisconnectedSeatsLocked(room);
                } else {
                    room.setCurrentTurn(mark.opposite());
                    scheduleTurnTimerLocked(room);
                }

                room.incrementRevision();
                broadcast = room.toStateEvent(false);
                hostCodeSync = captureHostCodeSyncIfChangedLocked(room, previousHost);
            }
        } finally {
            room.lock().unlock();
        }

        if (dedupReplay != null) {
            sendToUserSession(userId, sessionId, dedupReplay);
        }
        if (broadcast != null) {
            broadcastState(roomId, broadcast);
        }
        dispatchHostCodeSync(hostCodeSync);
    }

    public void resign(String sessionId, UUID userId, UUID roomId) {
        CaroRoom room = requireJoinedRoom(sessionId, userId, roomId);
        if (room == null) return;

        CaroStateEvent broadcast = null;
        HostCodeSync hostCodeSync = null;
        room.lock().lock();
        try {
            if (room.isClosed()) {
                return;
            }
            if (room.status() != CaroGameStatus.PLAYING) {
                sendError(userId, sessionId, roomId, null, "MATCH_NOT_PLAYING", "Hiện không có ván đấu đang diễn ra.");
                return;
            }
            CaroMark mark = room.markOf(userId);
            if (mark == null) {
                sendError(userId, sessionId, roomId, null, "NOT_SEATED", "Khán giả không thể đầu hàng.");
                return;
            }
            UUID previousHost = room.hostUserId();
            finishMatch(room, mark.opposite(), CaroWinReason.RESIGN, List.of());
            cleanupDisconnectedSeatsLocked(room);
            room.incrementRevision();
            broadcast = room.toStateEvent(false);
            hostCodeSync = captureHostCodeSyncIfChangedLocked(room, previousHost);
        } finally {
            room.lock().unlock();
        }

        if (broadcast != null) {
            broadcastState(roomId, broadcast);
        }
        dispatchHostCodeSync(hostCodeSync);
    }

    public void requestRematch(String sessionId, UUID userId, UUID roomId) {
        CaroRoom room = requireJoinedRoom(sessionId, userId, roomId);
        if (room == null) return;

        CaroStateEvent broadcast = null;
        room.lock().lock();
        try {
            if (room.isClosed()) {
                return;
            }
            if (room.status() != CaroGameStatus.FINISHED) {
                sendError(userId, sessionId, roomId, null, "INVALID_PHASE", "Chỉ có thể chơi lại sau khi ván đấu kết thúc.");
                return;
            }
            SeatState seat = room.seatOf(userId);
            if (seat == null) {
                sendError(userId, sessionId, roomId, null, "NOT_SEATED", "Khán giả không thể yêu cầu chơi lại.");
                return;
            }
            seat.setRematchRequested(!seat.rematchRequested());

            SeatState x = room.playerX();
            SeatState o = room.playerO();
            if (x != null && o != null && x.connected() && o.connected()
                    && x.rematchRequested() && o.rematchRequested()) {
                room.setStartingMark(room.startingMark().opposite());
                startMatchLocked(room);
            } else {
                room.incrementRevision();
            }
            broadcast = room.toStateEvent(false);
        } finally {
            room.lock().unlock();
        }

        if (broadcast != null) {
            broadcastState(roomId, broadcast);
        }
    }

    public void sendChat(String sessionId, UUID userId, UUID roomId, byte[] rawPayload) {
        CaroRoom room = requireJoinedRoom(sessionId, userId, roomId);
        if (room == null) return;

        if (rawPayload == null || rawPayload.length == 0 || rawPayload.length > MAX_RAW_PAYLOAD_BYTES) {
            sendError(userId, sessionId, roomId, null, "CHAT_INVALID_PAYLOAD", "Tin nhắn không hợp lệ.");
            return;
        }
        JsonNode root;
        try {
            root = STRICT_MAPPER.readTree(rawPayload);
        } catch (IOException ignored) {
            sendError(userId, sessionId, roomId, null, "CHAT_INVALID_PAYLOAD", "Tin nhắn không hợp lệ.");
            return;
        }
        if (root == null || !root.isObject()) {
            sendError(userId, sessionId, roomId, null, "CHAT_INVALID_PAYLOAD", "Tin nhắn không hợp lệ.");
            return;
        }

        UUID clientMessageId = parseStrictUuid(root.get("clientMessageId"));
        if (clientMessageId == null) {
            sendError(userId, sessionId, roomId, null, "CHAT_INVALID_PAYLOAD", "Thiếu mã tin nhắn.");
            return;
        }
        String clientMsgIdStr = clientMessageId.toString();

        JsonNode contentNode = root.get("content");
        if (contentNode == null || !contentNode.isTextual()) {
            sendError(userId, sessionId, roomId, clientMsgIdStr, "CHAT_INVALID_PAYLOAD", "Nội dung tin nhắn không hợp lệ.");
            return;
        }
        String trimmed = trimEcmaScript(contentNode.asText());
        if (trimmed.isEmpty()) {
            sendError(userId, sessionId, roomId, clientMsgIdStr, "CHAT_EMPTY", "Vui lòng nhập nội dung tin nhắn.");
            return;
        }
        if (trimmed.codePointCount(0, trimmed.length()) > MAX_CHAT_CODEPOINTS) {
            sendError(userId, sessionId, roomId, clientMsgIdStr, "CHAT_TOO_LONG", "Tin nhắn tối đa 200 ký tự.");
            return;
        }
        if (hasDisallowedControlChars(trimmed)) {
            sendError(userId, sessionId, roomId, clientMsgIdStr, "CHAT_INVALID_PAYLOAD", "Tin nhắn chứa ký tự không hợp lệ.");
            return;
        }

        CaroChatMessage acceptedMessage = null;
        CaroChatMessage duplicateMessage = null;

        room.lock().lock();
        try {
            if (room.isClosed()) {
                return;
            }
            Participant participant = room.participants().get(userId);
            if (participant == null) {
                sendError(userId, sessionId, roomId, clientMsgIdStr, "NOT_JOINED", "Bạn chưa vào bàn chơi.");
                return;
            }

            ChatDedupKey dedupKey = new ChatDedupKey(userId, clientMessageId);
            CaroChatMessage existing = room.chatDedup().get(dedupKey);
            if (existing != null) {
                if (existing.content().equals(trimmed)) {
                    duplicateMessage = existing;
                } else {
                    sendError(userId, sessionId, roomId, clientMsgIdStr, "CHAT_INVALID_PAYLOAD", "Mã tin nhắn bị trùng với nội dung khác.");
                    return;
                }
            } else {
                Instant now = registry.clock().instant();
                Deque<Instant> timestamps = room.chatRateLimits().computeIfAbsent(userId, ignored -> new ArrayDeque<>());
                while (!timestamps.isEmpty() && !timestamps.peekFirst().plus(CaroRoomRegistry.CHAT_RATE_LIMIT_WINDOW).isAfter(now)) {
                    timestamps.removeFirst();
                }
                if (timestamps.size() >= CaroRoomRegistry.CHAT_RATE_LIMIT_MAX) {
                    sendError(userId, sessionId, roomId, clientMsgIdStr, "CHAT_RATE_LIMITED", "Bạn gửi tin quá nhanh, vui lòng đợi vài giây.");
                    return;
                }
                timestamps.addLast(now);

                acceptedMessage = new CaroChatMessage(
                        UUID.randomUUID(),
                        roomId,
                        userId,
                        participant.displayName(),
                        participant.avatarKey(),
                        trimmed,
                        now,
                        room.nextChatSequence(),
                        clientMessageId
                );

                if (room.chatHistory().size() >= CaroRoomRegistry.MAX_CHAT_HISTORY) {
                    CaroChatMessage evicted = room.chatHistory().removeFirst();
                    room.chatDedup().remove(new ChatDedupKey(evicted.senderId(), evicted.clientMessageId()));
                }
                room.chatHistory().addLast(acceptedMessage);
                room.chatDedup().put(dedupKey, acceptedMessage);
            }
        } finally {
            room.lock().unlock();
        }

        if (duplicateMessage != null) {
            sendToUserSession(userId, sessionId, CaroChatEvent.ChatMessageEvent.of(duplicateMessage));
        } else if (acceptedMessage != null) {
            CaroChatEvent.ChatMessageEvent event = CaroChatEvent.ChatMessageEvent.of(acceptedMessage);
            messaging.convertAndSend(chatTopic(roomId), event);
            sendToUserSession(userId, sessionId, event);
        }
    }

    public void emitControllerError(UUID userId, String sessionId, UUID roomId, String code, String message) {
        if (userId != null && sessionId != null) {
            sendError(userId, sessionId, roomId, null, code, message);
        }
    }

    // -------------------------------------------------------------------------
    // Internal Match Lifecycle & Timers (called under room.lock())
    // -------------------------------------------------------------------------

    private void startMatchLocked(CaroRoom room) {
        room.cancelAllTimers();
        room.resetBoard();
        room.setStatus(CaroGameStatus.PLAYING);
        room.setCurrentTurn(room.startingMark());
        if (room.playerX() != null) {
            room.playerX().setReady(true);
            room.playerX().setRematchRequested(false);
        }
        if (room.playerO() != null) {
            room.playerO().setReady(true);
            room.playerO().setRematchRequested(false);
        }
        scheduleTurnTimerLocked(room);
        room.incrementRevision();
    }

    private void finishMatch(CaroRoom room, CaroMark winner, CaroWinReason reason, List<CaroCell> winningLine) {
        room.cancelAllTimers();
        room.setStatus(CaroGameStatus.FINISHED);
        room.setCurrentTurn(null);
        room.setTurnDeadlineEpochMs(null);
        room.setWinner(winner);
        room.setWinReason(reason);
        room.setWinningLine(winningLine);
        if (winner == CaroMark.X) {
            room.incrementScoreX();
        } else if (winner == CaroMark.O) {
            room.incrementScoreO();
        } else if (reason == CaroWinReason.DRAW) {
            room.incrementDraws();
        }
        if (room.playerX() != null) {
            room.playerX().setReady(false);
            room.playerX().setRematchRequested(false);
        }
        if (room.playerO() != null) {
            room.playerO().setReady(false);
            room.playerO().setRematchRequested(false);
        }
    }

    private void scheduleTurnTimerLocked(CaroRoom room) {
        room.cancelTurnTimer();
        Instant deadline = registry.clock().instant().plusSeconds(room.turnSeconds());
        room.setTurnDeadlineEpochMs(deadline.toEpochMilli());
        if (turnScheduler == null) {
            return;
        }
        int expectedMoveCount = room.moveCount();
        CaroMark expectedTurn = room.currentTurn();
        ScheduledFuture<?> future = turnScheduler.schedule(
                () -> handleTurnTimeout(room, expectedMoveCount, expectedTurn),
                deadline
        );
        room.setTurnTimerFuture(future);
    }

    private void handleTurnTimeout(CaroRoom room, int expectedMoveCount, CaroMark expectedTurn) {
        CaroStateEvent broadcast = null;
        HostCodeSync hostCodeSync = null;
        room.lock().lock();
        try {
            if (room.isClosed()
                    || room.status() != CaroGameStatus.PLAYING
                    || room.moveCount() != expectedMoveCount
                    || room.currentTurn() != expectedTurn) {
                return;
            }
            UUID previousHost = room.hostUserId();
            finishMatch(room, expectedTurn.opposite(), CaroWinReason.TIMEOUT, List.of());
            cleanupDisconnectedSeatsLocked(room);
            room.incrementRevision();
            broadcast = room.toStateEvent(false);
            hostCodeSync = captureHostCodeSyncIfChangedLocked(room, previousHost);
        } finally {
            room.lock().unlock();
        }

        if (broadcast != null) {
            broadcastState(room.id(), broadcast);
        }
        dispatchHostCodeSync(hostCodeSync);
    }

    private void scheduleDisconnectForfeit(CaroRoom room, CaroMark mark, UUID userId) {
        room.cancelDisconnectTimer(mark);
        if (turnScheduler == null) {
            return;
        }
        Instant deadline = registry.clock().instant().plus(DISCONNECT_GRACE_PERIOD);
        ScheduledFuture<?> future = turnScheduler.schedule(
                () -> handleDisconnectForfeit(room, mark, userId),
                deadline
        );
        room.disconnectTimers().put(mark, future);
    }

    private void handleDisconnectForfeit(CaroRoom room, CaroMark mark, UUID userId) {
        CaroStateEvent broadcast = null;
        HostCodeSync hostCodeSync = null;
        room.lock().lock();
        try {
            if (room.isClosed() || room.status() != CaroGameStatus.PLAYING) {
                return;
            }
            SeatState seat = room.seatFor(mark);
            if (seat == null || !seat.userId().equals(userId) || seat.connected()) {
                return;
            }
            UUID previousHost = room.hostUserId();
            finishMatch(room, mark.opposite(), CaroWinReason.FORFEIT_DISCONNECT, List.of());
            cleanupDisconnectedSeatsLocked(room);
            room.incrementRevision();
            broadcast = room.toStateEvent(false);
            hostCodeSync = captureHostCodeSyncIfChangedLocked(room, previousHost);
        } finally {
            room.lock().unlock();
        }

        if (broadcast != null) {
            broadcastState(room.id(), broadcast);
        }
        dispatchHostCodeSync(hostCodeSync);
    }

    private void cleanupDisconnectedSeatsLocked(CaroRoom room) {
        for (CaroMark mark : CaroMark.values()) {
            SeatState seat = room.seatFor(mark);
            if (seat == null || seat.connected()) {
                continue;
            }
            Participant participant = room.participants().get(seat.userId());
            if (participant == null || participant.sessions().isEmpty()) {
                room.participants().remove(seat.userId());
                room.setSeatFor(mark, null);
                migrateHostIfNeeded(room, seat.userId());
            }
        }
        if (room.participants().isEmpty()) {
            room.setEmptySince(registry.clock().instant());
        }
    }

    private record HostCodeSync(UUID hostUserId, List<String> sessions, CaroStateEvent state) {}

    private HostCodeSync captureHostCodeSyncIfChangedLocked(CaroRoom room, UUID previousHost) {
        UUID newHostId = room.hostUserId();
        if (newHostId == null
                || newHostId.equals(previousHost)
                || !"PRIVATE".equals(room.visibility())
                || room.isClosed()) {
            return null;
        }
        Participant host = room.participants().get(newHostId);
        if (host == null || host.sessions().isEmpty()) {
            return null;
        }
        return new HostCodeSync(newHostId, List.copyOf(host.sessions()), room.toStateEvent(true));
    }

    private void dispatchHostCodeSync(HostCodeSync sync) {
        if (sync == null) {
            return;
        }
        for (String hostSessionId : sync.sessions()) {
            sendToUserSession(sync.hostUserId(), hostSessionId, sync.state());
        }
    }

    private static boolean bothPlayersReady(CaroRoom room) {
        SeatState x = room.playerX();
        SeatState o = room.playerO();
        return x != null && o != null && x.connected() && o.connected() && x.ready() && o.ready();
    }

    private static void resetReadyFlags(CaroRoom room) {
        if (room.playerX() != null) {
            room.playerX().setReady(false);
            room.playerX().setRematchRequested(false);
        }
        if (room.playerO() != null) {
            room.playerO().setReady(false);
            room.playerO().setRematchRequested(false);
        }
    }

    private static void migrateHostIfNeeded(CaroRoom room, UUID departingUserId) {
        if (!departingUserId.equals(room.hostUserId())) {
            return;
        }
        SeatState next = room.playerX() != null ? room.playerX() : room.playerO();
        if (next != null) {
            room.setHost(next.userId(), next.displayName());
            return;
        }
        for (UUID specId : room.spectators()) {
            Participant p = room.participants().get(specId);
            if (p != null) {
                room.setHost(p.userId(), p.displayName());
                return;
            }
        }
    }

    // -------------------------------------------------------------------------
    // Helpers
    // -------------------------------------------------------------------------

    private CaroRoom requireActiveRoom(UUID roomId) {
        CaroRoom room = registry.getRoom(roomId);
        if (room == null || room.isClosed()) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Bàn chơi không tồn tại hoặc đã đóng");
        }
        return room;
    }

    private CaroRoom requireJoinedRoom(String sessionId, UUID userId, UUID roomId) {
        if (sessionId == null || userId == null || roomId == null) {
            return null;
        }
        if (!security.isActive(sessionId)) {
            sendError(userId, sessionId, roomId, null, "UNAUTHORIZED", "Phiên kết nối đã hết hạn.");
            return null;
        }
        if (!registry.containsSession(sessionId, roomId)) {
            sendError(userId, sessionId, roomId, null, "NOT_JOINED", "Bạn chưa tham gia bàn chơi này.");
            return null;
        }
        CaroRoom room = registry.getRoom(roomId);
        if (room == null || room.isClosed()) {
            sendError(userId, sessionId, roomId, null, "ROOM_NOT_FOUND", "Bàn chơi không tồn tại hoặc đã đóng.");
            return null;
        }
        return room;
    }

    private void broadcastState(UUID roomId, CaroStateEvent event) {
        messaging.convertAndSend(stateTopic(roomId), event);
    }

    private void sendError(UUID userId, String sessionId, UUID roomId, String clientActionId, String code, String message) {
        sendToUserSession(userId, sessionId, CaroErrorEvent.of(roomId, clientActionId, code, message));
    }

    private void sendToUserSession(UUID userId, String sessionId, Object payload) {
        SimpMessageHeaderAccessor headers = SimpMessageHeaderAccessor.create(SimpMessageType.MESSAGE);
        headers.setSessionId(sessionId);
        headers.setLeaveMutable(true);
        messaging.convertAndSendToUser(userId.toString(), USER_GAME_QUEUE, payload, headers.getMessageHeaders());
    }

    private static String stateTopic(UUID roomId) {
        return "/topic/games/caro/" + roomId + "/state";
    }

    private static String chatTopic(UUID roomId) {
        return "/topic/games/caro/" + roomId + "/chat";
    }

    private static UUID parseStrictUuid(JsonNode node) {
        if (node == null || !node.isTextual()) return null;
        String text = node.asText();
        return UUID_PATTERN.matcher(text).matches() ? UUID.fromString(text) : null;
    }

    private static boolean hasDisallowedControlChars(String value) {
        for (int i = 0; i < value.length(); ) {
            char ch = value.charAt(i);
            if (Character.isSurrogate(ch)) {
                if (!Character.isHighSurrogate(ch) || i + 1 >= value.length() || !Character.isLowSurrogate(value.charAt(i + 1))) {
                    return true;
                }
                int cp = Character.codePointAt(value, i);
                if (isDisallowedCp(cp)) return true;
                i += 2;
            } else {
                if (isDisallowedCp(ch)) return true;
                i += 1;
            }
        }
        return false;
    }

    private static boolean isDisallowedCp(int cp) {
        if (cp != '\n' && Character.isISOControl(cp)) return true;
        return cp == 0x061C
                || cp == 0x200E
                || cp == 0x200F
                || (cp >= 0x202A && cp <= 0x202E)
                || (cp >= 0x2066 && cp <= 0x2069);
    }

    private static String trimEcmaScript(String value) {
        int start = 0;
        int end = value.length();
        while (start < end) {
            int cp = value.codePointAt(start);
            if (!isEcmaWhitespace(cp)) {
                break;
            }
            start += Character.charCount(cp);
        }
        while (end > start) {
            int cp = value.codePointBefore(end);
            if (!isEcmaWhitespace(cp)) {
                break;
            }
            end -= Character.charCount(cp);
        }
        return value.substring(start, end);
    }

    public record AdminLiveCaroRoom(
            UUID id,
            String name,
            String visibility,
            String inviteCode,
            String status,
            UUID hostUserId,
            String hostDisplayName,
            int seatedCount,
            int spectatorCount,
            int participantCount,
            Instant createdAt
    ) {}

    public List<AdminLiveCaroRoom> listAllRoomsForAdmin() {
        return registry.listAllActiveRooms().stream()
                .map(room -> {
                    room.lock().lock();
                    try {
                        if (room.isClosed()) {
                            return null;
                        }
                        CaroRoomSummaryResponse summary = room.toSummary(true);
                        int seated = (room.playerX() != null ? 1 : 0) + (room.playerO() != null ? 1 : 0);
                        return new AdminLiveCaroRoom(
                                room.id(),
                                room.name(),
                                room.visibility(),
                                room.inviteCode(),
                                room.status().name(),
                                room.hostUserId(),
                                summary.hostDisplayName(),
                                seated,
                                room.spectators().size(),
                                room.participants().size(),
                                room.createdAt()
                        );
                    } finally {
                        room.lock().unlock();
                    }
                })
                .filter(Objects::nonNull)
                .toList();
    }

    public boolean forceCloseRoom(UUID roomId, String reason) {
        CaroRoom room = registry.getRoom(roomId);
        if (room == null) {
            return false;
        }
        String safeReason = (reason == null || reason.isBlank())
                ? "Bàn Caro đã được quản trị viên đóng."
                : reason.trim();
        List<java.util.Map.Entry<UUID, Set<String>>> targets = new java.util.ArrayList<>();
        room.lock().lock();
        try {
            if (room.isClosed()) {
                return false;
            }
            for (Participant p : room.participants().values()) {
                targets.add(java.util.Map.entry(p.userId(), Set.copyOf(p.sessions())));
            }
            registry.closeRoom(room);
            for (java.util.Map.Entry<UUID, Set<String>> target : targets) {
                for (String sid : target.getValue()) {
                    registry.unbindSession(sid);
                }
            }
        } finally {
            room.lock().unlock();
        }
        CaroErrorEvent err = CaroErrorEvent.of(roomId, null, "ROOM_CLOSED_BY_ADMIN", safeReason);
        for (java.util.Map.Entry<UUID, Set<String>> target : targets) {
            for (String sid : target.getValue()) {
                sendCaroErrorToSession(target.getKey(), sid, err);
            }
        }
        return true;
    }

    public int kickUserEverywhere(UUID userId, String reason) {
        if (userId == null) {
            return 0;
        }
        String safeReason = (reason == null || reason.isBlank())
                ? "Tài khoản đã bị tạm khóa bởi quản trị viên."
                : reason.trim();
        int affected = 0;
        for (CaroRoom room : registry.listAllActiveRooms()) {
            Set<String> removedSessions = null;
            room.lock().lock();
            try {
                Participant p = room.participants().get(userId);
                if (p == null) {
                    continue;
                }
                removedSessions = Set.copyOf(p.sessions());
                for (String sid : removedSessions) {
                    registry.unbindSession(sid);
                }
                p.sessions().clear();
                room.participants().remove(userId);
                room.spectators().remove(userId);
                if (room.playerX() != null && userId.equals(room.playerX().userId())) {
                    room.setPlayerX(null);
                }
                if (room.playerO() != null && userId.equals(room.playerO().userId())) {
                    room.setPlayerO(null);
                }
                affected++;
                if (room.participants().isEmpty()) {
                    registry.closeRoom(room);
                } else {
                    if (userId.equals(room.hostUserId())) {
                        Participant nextHost = room.participants().values().iterator().next();
                        room.setHost(nextHost.userId(), nextHost.displayName());
                    }
                    room.incrementRevision();
                    messaging.convertAndSend("/topic/games/caro/" + room.id() + "/state", room.toStateEvent(false));
                }
            } finally {
                room.lock().unlock();
            }
            if (removedSessions != null) {
                CaroErrorEvent err = CaroErrorEvent.of(room.id(), null, "ACCOUNT_SUSPENDED", safeReason);
                for (String sid : removedSessions) {
                    sendCaroErrorToSession(userId, sid, err);
                }
            }
        }
        return affected;
    }

    private void sendCaroErrorToSession(UUID userId, String sessionId, CaroErrorEvent event) {
        SimpMessageHeaderAccessor headers = SimpMessageHeaderAccessor.create(SimpMessageType.MESSAGE);
        headers.setSessionId(sessionId);
        headers.setLeaveMutable(true);
        messaging.convertAndSendToUser(userId.toString(), USER_GAME_QUEUE, event, headers.getMessageHeaders());
    }

    private static boolean isEcmaWhitespace(int cp) {
        return cp == 0x0020
                || (cp >= 0x0009 && cp <= 0x000D)
                || cp == 0x00A0
                || cp == 0x1680
                || (cp >= 0x2000 && cp <= 0x200A)
                || cp == 0x2028
                || cp == 0x2029
                || cp == 0x202F
                || cp == 0x205F
                || cp == 0x3000
                || cp == 0xFEFF;
    }
}
