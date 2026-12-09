package com.lofi.studyroombackend.game.engine;

import com.fasterxml.jackson.databind.DeserializationFeature;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.lofi.studyroombackend.entity.UserEntity;
import com.lofi.studyroombackend.game.engine.GameRoomRegistry.ChatDedupKey;
import com.lofi.studyroombackend.game.engine.GameRoomRegistry.GameRoom;
import com.lofi.studyroombackend.game.engine.GameRoomRegistry.Participant;
import com.lofi.studyroombackend.game.engine.GameRoomRegistry.SeatState;
import com.lofi.studyroombackend.game.engine.GameRoomRegistry.SessionBinding;
import com.lofi.studyroombackend.game.engine.dto.CreateGameRoomRequest;
import com.lofi.studyroombackend.game.engine.dto.GameChatEvent;
import com.lofi.studyroombackend.game.engine.dto.GameChatMessage;
import com.lofi.studyroombackend.game.engine.dto.GameErrorEvent;
import com.lofi.studyroombackend.game.engine.dto.GameRoomSummaryResponse;
import com.lofi.studyroombackend.game.engine.dto.GameStateEvent;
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
import java.util.ArrayList;
import java.util.Deque;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.UUID;
import java.util.concurrent.ScheduledFuture;
import java.util.regex.Pattern;

@Service
public class GameSessionService {
    public static final Duration DISCONNECT_GRACE_PERIOD = Duration.ofSeconds(15);
    public static final Duration PRUNE_INTERVAL = Duration.ofSeconds(60);
    public static final int MAX_CHAT_CODEPOINTS = 200;
    public static final int MAX_RAW_PAYLOAD_BYTES = 8192;

    private static final String USER_GAME_QUEUE = "/queue/game";
    private static final Pattern INVITE_CODE_PATTERN = Pattern.compile("^[A-Za-z0-9]{6}$");
    private static final Pattern UUID_PATTERN = Pattern.compile(
            "^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$");
    private static final ObjectMapper STRICT_MAPPER = new ObjectMapper()
            .configure(DeserializationFeature.FAIL_ON_TRAILING_TOKENS, true);

    private final GameRoomRegistry registry;
    private final GameEngineCatalog catalog;
    private final UserRepository userRepository;
    private final StompSecurityInterceptor security;
    private final SimpMessagingTemplate messaging;
    private final TaskScheduler scheduler;

    public GameSessionService(GameRoomRegistry registry,
                              GameEngineCatalog catalog,
                              UserRepository userRepository,
                              StompSecurityInterceptor security,
                              SimpMessagingTemplate messaging) {
        this(registry, catalog, userRepository, security, messaging, null);
    }

    @Autowired
    public GameSessionService(GameRoomRegistry registry,
                              GameEngineCatalog catalog,
                              UserRepository userRepository,
                              StompSecurityInterceptor security,
                              SimpMessagingTemplate messaging,
                              @Qualifier("gameTurnScheduler") ObjectProvider<TaskScheduler> schedulerProvider) {
        this.registry = registry;
        this.catalog = catalog;
        this.userRepository = userRepository;
        this.security = security;
        this.messaging = messaging;
        this.scheduler = schedulerProvider == null ? null : schedulerProvider.getIfAvailable();
        if (this.scheduler != null) {
            this.scheduler.scheduleAtFixedRate(registry::pruneIdleRooms, PRUNE_INTERVAL);
        }
    }

    // -------------------------------------------------------------------------
    // REST Catalog & Lobby APIs
    // -------------------------------------------------------------------------

    public List<GameCatalogEntry> listCatalog() {
        return catalog.listCatalog();
    }

    public List<GameRoomSummaryResponse> listPublicRooms(String rawGameType, UUID currentUserId) {
        GameType filter = null;
        if (rawGameType != null && !rawGameType.isBlank()) {
            filter = GameType.fromSlug(rawGameType);
            if (filter == null) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Loại trò chơi không hợp lệ");
            }
        }
        return registry.listPublicRooms(filter).stream()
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

    public synchronized GameRoomSummaryResponse createRoom(CreateGameRoomRequest request, UUID userId) {
        if (userId == null) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Bạn chưa đăng nhập");
        }
        UserEntity user = userRepository.findById(userId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Tài khoản không còn tồn tại"));

        GameType gameType = GameType.fromSlug(request.getGameType());
        GameEngine engine = catalog.get(gameType);
        if (gameType == null || engine == null) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Trò chơi chưa được hỗ trợ");
        }
        GameCatalogEntry entry = engine.catalogEntry();

        String name = request.getName() == null ? "" : request.getName().trim();
        if (name.isEmpty() || name.length() > 60) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Tên bàn cần từ 1 đến 60 ký tự");
        }

        String visibility = request.getVisibility() == null ? "PUBLIC" : request.getVisibility().trim().toUpperCase(Locale.ROOT);
        if (!"PUBLIC".equals(visibility) && !"PRIVATE".equals(visibility)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Chế độ phòng không hợp lệ");
        }

        int turnSeconds = request.getTurnSeconds() == null ? entry.defaultTurnSeconds() : request.getTurnSeconds();
        if (!entry.allowedTurnSeconds().isEmpty() && !entry.allowedTurnSeconds().contains(turnSeconds)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Thời gian lượt không hợp lệ cho trò chơi này");
        }

        Map<String, Object> config;
        try {
            config = engine.validateAndNormalizeConfig(request.getConfig());
        } catch (IllegalArgumentException ex) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, ex.getMessage());
        }

        if (registry.countHostedRooms(userId) >= GameRoomRegistry.MAX_ROOMS_PER_HOST) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "Bạn chỉ được tạo tối đa " + GameRoomRegistry.MAX_ROOMS_PER_HOST + " bàn đang mở");
        }

        GameRoom room = registry.createRoom(gameType, entry.mode(), name, visibility, turnSeconds,
                config, userId, user.getDisplayName());
        if (room == null) {
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "Hệ thống bàn chơi đang quá tải, vui lòng thử lại sau");
        }
        return room.toSummary(true);
    }

    public GameRoomSummaryResponse getRoom(UUID roomId, UUID currentUserId) {
        GameRoom room = requireActiveRoom(roomId);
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

    public GameRoomSummaryResponse joinByInviteCode(String rawCode, UUID currentUserId) {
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
        GameRoom room = registry.findByInviteCode(trimmed.toUpperCase(Locale.ROOT));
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

        GameRoom room = registry.getRoom(roomId);
        if (room == null || room.isClosed()) {
            sendError(userId, sessionId, roomId, null, "ROOM_NOT_FOUND", "Bàn chơi không tồn tại hoặc đã đóng.");
            return;
        }
        GameEngine engine = catalog.get(room.gameType());
        if (engine == null) {
            sendError(userId, sessionId, roomId, null, "UNSUPPORTED_GAME", "Trò chơi không khả dụng.");
            return;
        }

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

        GameStateEvent personalSnapshot;
        List<GameChatMessage> chatSnapshot;
        OutboundDispatch dispatch;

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
                boolean hasFreeSeat = room.status() == GameRoomStatus.WAITING
                        && (room.player1() == null || room.player2() == null);
                if (!hasFreeSeat && room.spectators().size() >= GameRoomRegistry.MAX_SPECTATORS) {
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
                PlayerSlot slot = room.slotOf(userId);
                if (slot != null) {
                    room.cancelDisconnectTimer(slot);
                }
            } else if (!room.spectators().contains(userId)) {
                if (room.status() == GameRoomStatus.WAITING && room.player1() == null) {
                    room.setPlayer1(new SeatState(userId, user.getDisplayName(), user.getAvatarKey(), true));
                } else if (room.status() == GameRoomStatus.WAITING && room.player2() == null) {
                    room.setPlayer2(new SeatState(userId, user.getDisplayName(), user.getAvatarKey(), true));
                } else {
                    room.spectators().add(userId);
                }
            }

            if (isNewSessionForParticipant) {
                room.incrementRevision();
            }
            boolean showCode = "PUBLIC".equals(room.visibility()) || userId.equals(room.hostUserId());
            personalSnapshot = room.toStateEvent(engine, room.slotOf(userId), showCode);
            chatSnapshot = List.copyOf(room.chatHistory());
            dispatch = captureDispatchLocked(room, engine, room.hostUserId());
        } finally {
            room.lock().unlock();
        }

        if (engine.hasHiddenState()) {
            sendOutboundDispatch(dispatch);
            sendToUserSession(userId, sessionId, GameChatEvent.ChatHistoryEvent.of(roomId, chatSnapshot));
        } else {
            sendToUserSession(userId, sessionId, personalSnapshot);
            sendToUserSession(userId, sessionId, GameChatEvent.ChatHistoryEvent.of(roomId, chatSnapshot));
            sendOutboundDispatch(dispatch);
        }
    }

    public void leave(String sessionId, UUID userId, UUID roomId) {
        if (sessionId == null || userId == null || roomId == null) {
            return;
        }
        SessionBinding binding = registry.unbindSession(sessionId);
        if (binding == null || !binding.roomId().equals(roomId)) {
            return;
        }
        GameRoom room = registry.getRoom(roomId);
        if (room == null) {
            return;
        }
        GameEngine engine = catalog.get(room.gameType());
        if (engine == null) {
            return;
        }

        OutboundDispatch dispatch = null;

        room.lock().lock();
        try {
            if (room.isClosed()) {
                return;
            }
            Participant participant = room.participants().get(userId);
            if (participant != null) {
                participant.sessions().remove(sessionId);
                if (!participant.sessions().isEmpty()) {
                    return;
                }
                room.participants().remove(userId);
            }

            UUID previousHost = room.hostUserId();
            PlayerSlot slot = room.slotOf(userId);
            if (slot != null) {
                room.cancelDisconnectTimer(slot);
                if (room.status() == GameRoomStatus.PLAYING) {
                    finishMatchLocked(room, slot.opposite(), GameWinReason.RESIGN);
                }
                room.setSeatFor(slot, null);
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
            dispatch = captureDispatchLocked(room, engine, previousHost);
        } finally {
            room.lock().unlock();
        }

        sendOutboundDispatch(dispatch);
    }

    @EventListener
    public void onDisconnect(SessionDisconnectEvent event) {
        String sessionId = event.getSessionId();
        SessionBinding binding = registry.unbindSession(sessionId);
        if (binding == null) {
            return;
        }
        GameRoom room = registry.getRoom(binding.roomId());
        if (room == null) {
            return;
        }
        GameEngine engine = catalog.get(room.gameType());
        if (engine == null) {
            return;
        }

        UUID userId = binding.userId();
        OutboundDispatch dispatch = null;

        room.lock().lock();
        try {
            if (room.isClosed()) {
                return;
            }
            Participant participant = room.participants().get(userId);
            if (participant != null) {
                participant.sessions().remove(sessionId);
                if (!participant.sessions().isEmpty()) {
                    return;
                }
            }

            UUID previousHost = room.hostUserId();
            PlayerSlot slot = room.slotOf(userId);
            if (room.status() == GameRoomStatus.PLAYING && slot != null) {
                SeatState seat = room.seatFor(slot);
                if (seat != null) {
                    seat.setConnected(false);
                    scheduleDisconnectForfeit(room, engine, slot, userId);
                    room.incrementRevision();
                    dispatch = captureDispatchLocked(room, engine, previousHost);
                }
            } else {
                room.participants().remove(userId);
                if (slot != null) {
                    room.setSeatFor(slot, null);
                    resetReadyFlags(room);
                } else {
                    room.spectators().remove(userId);
                }
                migrateHostIfNeeded(room, userId);
                if (room.participants().isEmpty()) {
                    room.setEmptySince(registry.clock().instant());
                }
                room.incrementRevision();
                dispatch = captureDispatchLocked(room, engine, previousHost);
            }
        } finally {
            room.lock().unlock();
        }

        sendOutboundDispatch(dispatch);
    }

    public void changeSeat(String sessionId, UUID userId, UUID roomId, String rawSeat) {
        GameRoom room = requireJoinedRoom(sessionId, userId, roomId);
        if (room == null) return;
        GameEngine engine = catalog.get(room.gameType());
        if (engine == null) return;

        String target = rawSeat == null ? "" : rawSeat.trim().toUpperCase(Locale.ROOT);
        PlayerSlot desiredSlot = switch (target) {
            case "P1", "X" -> PlayerSlot.P1;
            case "P2", "O" -> PlayerSlot.P2;
            case "SPECTATOR" -> null;
            default -> {
                sendError(userId, sessionId, roomId, null, "INVALID_SEAT", "Vị trí ghế không hợp lệ.");
                yield null;
            }
        };
        if (!"SPECTATOR".equals(target) && desiredSlot == null) {
            return;
        }

        OutboundDispatch dispatch = null;
        room.lock().lock();
        try {
            if (room.isClosed()) {
                sendError(userId, sessionId, roomId, null, "ROOM_NOT_FOUND", "Bàn chơi đã đóng.");
                return;
            }
            if (room.status() == GameRoomStatus.PLAYING) {
                sendError(userId, sessionId, roomId, null, "MATCH_IN_PROGRESS", "Không thể đổi ghế khi ván đấu đang diễn ra.");
                return;
            }
            Participant participant = room.participants().get(userId);
            if (participant == null) {
                sendError(userId, sessionId, roomId, null, "NOT_JOINED", "Bạn chưa tham gia bàn chơi.");
                return;
            }

            PlayerSlot currentSlot = room.slotOf(userId);
            if ("SPECTATOR".equals(target)) {
                if (currentSlot == null) return;
                if (room.spectators().size() >= GameRoomRegistry.MAX_SPECTATORS) {
                    sendError(userId, sessionId, roomId, null, "SPECTATORS_FULL", "Khu vực khán giả đã đầy.");
                    return;
                }
                room.setSeatFor(currentSlot, null);
                room.spectators().add(userId);
            } else {
                if (currentSlot == desiredSlot) return;
                if (room.seatFor(desiredSlot) != null) {
                    sendError(userId, sessionId, roomId, null, "SEAT_TAKEN", "Ghế này đã có người ngồi.");
                    return;
                }
                if (currentSlot != null) {
                    room.setSeatFor(currentSlot, null);
                } else {
                    room.spectators().remove(userId);
                }
                room.setSeatFor(desiredSlot, new SeatState(userId, participant.displayName(), participant.avatarKey(), true));
            }

            if (room.status() == GameRoomStatus.FINISHED) {
                room.setStatus(GameRoomStatus.WAITING);
                room.resetMatchState(null);
            }
            resetReadyFlags(room);
            room.incrementRevision();
            dispatch = captureDispatchLocked(room, engine, room.hostUserId());
        } finally {
            room.lock().unlock();
        }

        sendOutboundDispatch(dispatch);
    }

    public void setReady(String sessionId, UUID userId, UUID roomId, boolean ready) {
        GameRoom room = requireJoinedRoom(sessionId, userId, roomId);
        if (room == null) return;
        GameEngine engine = catalog.get(room.gameType());
        if (engine == null) return;

        OutboundDispatch dispatch = null;
        room.lock().lock();
        try {
            if (room.isClosed()) {
                sendError(userId, sessionId, roomId, null, "ROOM_NOT_FOUND", "Bàn chơi đã đóng.");
                return;
            }
            if (room.status() != GameRoomStatus.WAITING) {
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
                startMatchLocked(room, engine);
            } else {
                room.incrementRevision();
            }
            dispatch = captureDispatchLocked(room, engine, room.hostUserId());
        } finally {
            room.lock().unlock();
        }

        sendOutboundDispatch(dispatch);
    }

    public void applyAction(String sessionId, UUID userId, UUID roomId, String rawActionType,
                            JsonNode payload, UUID clientActionId) {
        GameRoom room = requireJoinedRoom(sessionId, userId, roomId);
        if (room == null) return;
        GameEngine engine = catalog.get(room.gameType());
        if (engine == null) return;

        String actionIdStr = clientActionId == null ? null : clientActionId.toString();
        GameStateEvent dedupReplay = null;
        OutboundDispatch dispatch = null;

        room.lock().lock();
        try {
            if (room.isClosed()) {
                sendError(userId, sessionId, roomId, actionIdStr, "ROOM_NOT_FOUND", "Bàn chơi đã đóng.");
                return;
            }
            if (clientActionId != null && room.hasSeenAction(clientActionId)) {
                boolean showCode = "PUBLIC".equals(room.visibility()) || userId.equals(room.hostUserId());
                dedupReplay = room.toStateEvent(engine, room.slotOf(userId), showCode);
            } else {
                if (room.status() != GameRoomStatus.PLAYING || room.gameState() == null) {
                    sendError(userId, sessionId, roomId, actionIdStr, "MATCH_NOT_PLAYING", "Ván đấu chưa bắt đầu hoặc đã kết thúc.");
                    return;
                }
                PlayerSlot actor = room.slotOf(userId);
                if (actor == null) {
                    sendError(userId, sessionId, roomId, actionIdStr, "NOT_SEATED", "Bạn đang ở chế độ khán giả.");
                    return;
                }
                String actionType = rawActionType == null ? "" : rawActionType.trim().toUpperCase(Locale.ROOT);
                if (actionType.isEmpty()) {
                    sendError(userId, sessionId, roomId, actionIdStr, "INVALID_ACTION", "Thiếu loại thao tác.");
                    return;
                }

                UUID previousHost = room.hostUserId();
                ActionResult result = engine.applyAction(room.gameState(), actor, actionType, payload, registry.clock().instant());
                if (!result.accepted()) {
                    sendError(userId, sessionId, roomId, actionIdStr,
                            result.errorCode() != null ? result.errorCode() : "INVALID_ACTION",
                            result.errorMessage() != null ? result.errorMessage() : "Thao tác không hợp lệ.");
                    return;
                }

                if (clientActionId != null) {
                    room.recordActionIfNew(clientActionId);
                }

                if (result.matchFinished()) {
                    finishMatchLocked(room, result.winner(), result.winReason());
                    cleanupDisconnectedSeatsLocked(room);
                    room.incrementRevision();
                    dispatch = captureDispatchLocked(room, engine, previousHost);
                } else if (result.stateChanged()) {
                    syncTimersAfterTransitionLocked(room, engine, result.resetTurnTimer(), result.nextTick());
                    room.incrementRevision();
                    dispatch = captureDispatchLocked(room, engine, previousHost);
                }
            }
        } finally {
            room.lock().unlock();
        }

        if (dedupReplay != null) {
            sendToUserSession(userId, sessionId, dedupReplay);
        }
        sendOutboundDispatch(dispatch);
    }

    public void resign(String sessionId, UUID userId, UUID roomId) {
        GameRoom room = requireJoinedRoom(sessionId, userId, roomId);
        if (room == null) return;
        GameEngine engine = catalog.get(room.gameType());
        if (engine == null) return;

        OutboundDispatch dispatch = null;
        room.lock().lock();
        try {
            if (room.isClosed()) {
                return;
            }
            if (room.status() != GameRoomStatus.PLAYING) {
                sendError(userId, sessionId, roomId, null, "MATCH_NOT_PLAYING", "Hiện không có ván đấu đang diễn ra.");
                return;
            }
            PlayerSlot slot = room.slotOf(userId);
            if (slot == null) {
                sendError(userId, sessionId, roomId, null, "NOT_SEATED", "Khán giả không thể đầu hàng.");
                return;
            }
            UUID previousHost = room.hostUserId();
            finishMatchLocked(room, slot.opposite(), GameWinReason.RESIGN);
            cleanupDisconnectedSeatsLocked(room);
            room.incrementRevision();
            dispatch = captureDispatchLocked(room, engine, previousHost);
        } finally {
            room.lock().unlock();
        }

        sendOutboundDispatch(dispatch);
    }

    public void requestRematch(String sessionId, UUID userId, UUID roomId) {
        GameRoom room = requireJoinedRoom(sessionId, userId, roomId);
        if (room == null) return;
        GameEngine engine = catalog.get(room.gameType());
        if (engine == null) return;

        OutboundDispatch dispatch = null;
        room.lock().lock();
        try {
            if (room.isClosed()) {
                return;
            }
            if (room.status() != GameRoomStatus.FINISHED) {
                sendError(userId, sessionId, roomId, null, "INVALID_PHASE", "Chỉ có thể chơi lại sau khi ván đấu kết thúc.");
                return;
            }
            SeatState seat = room.seatOf(userId);
            if (seat == null) {
                sendError(userId, sessionId, roomId, null, "NOT_SEATED", "Khán giả không thể yêu cầu chơi lại.");
                return;
            }
            seat.setRematchRequested(!seat.rematchRequested());

            SeatState p1 = room.player1();
            SeatState p2 = room.player2();
            if (p1 != null && p2 != null && p1.connected() && p2.connected()
                    && p1.rematchRequested() && p2.rematchRequested()) {
                room.setStartingSlot(room.startingSlot().opposite());
                startMatchLocked(room, engine);
            } else {
                room.incrementRevision();
            }
            dispatch = captureDispatchLocked(room, engine, room.hostUserId());
        } finally {
            room.lock().unlock();
        }

        sendOutboundDispatch(dispatch);
    }

    public void sendChat(String sessionId, UUID userId, UUID roomId, byte[] rawPayload) {
        GameRoom room = requireJoinedRoom(sessionId, userId, roomId);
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

        GameChatMessage acceptedMessage = null;
        GameChatMessage duplicateMessage = null;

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
            GameChatMessage existing = room.chatDedup().get(dedupKey);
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
                while (!timestamps.isEmpty() && !timestamps.peekFirst().plus(GameRoomRegistry.CHAT_RATE_LIMIT_WINDOW).isAfter(now)) {
                    timestamps.removeFirst();
                }
                if (timestamps.size() >= GameRoomRegistry.CHAT_RATE_LIMIT_MAX) {
                    sendError(userId, sessionId, roomId, clientMsgIdStr, "CHAT_RATE_LIMITED", "Bạn gửi tin quá nhanh, vui lòng đợi vài giây.");
                    return;
                }
                timestamps.addLast(now);

                acceptedMessage = new GameChatMessage(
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

                if (room.chatHistory().size() >= GameRoomRegistry.MAX_CHAT_HISTORY) {
                    GameChatMessage evicted = room.chatHistory().removeFirst();
                    room.chatDedup().remove(new ChatDedupKey(evicted.senderId(), evicted.clientMessageId()));
                }
                room.chatHistory().addLast(acceptedMessage);
                room.chatDedup().put(dedupKey, acceptedMessage);
            }
        } finally {
            room.lock().unlock();
        }

        if (duplicateMessage != null) {
            sendToUserSession(userId, sessionId, GameChatEvent.ChatMessageEvent.of(duplicateMessage));
        } else if (acceptedMessage != null) {
            GameChatEvent.ChatMessageEvent event = GameChatEvent.ChatMessageEvent.of(acceptedMessage);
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

    private void startMatchLocked(GameRoom room, GameEngine engine) {
        room.cancelAllTimers();
        Instant now = registry.clock().instant();
        Map<String, Object> startConfig = new java.util.HashMap<>(room.config());
        startConfig.putIfAbsent("turnSeconds", room.turnSeconds());
        Object initial = engine.createInitialState(startConfig, room.startingSlot(), now);
        room.resetMatchState(initial);
        room.setStatus(GameRoomStatus.PLAYING);
        if (room.player1() != null) {
            room.player1().setReady(true);
            room.player1().setRematchRequested(false);
        }
        if (room.player2() != null) {
            room.player2().setReady(true);
            room.player2().setRematchRequested(false);
        }
        syncTimersAfterTransitionLocked(room, engine, true, engine.initialTick(initial));
        room.incrementRevision();
    }

    private void finishMatchLocked(GameRoom room, PlayerSlot winner, GameWinReason reason) {
        room.cancelAllTimers();
        room.setStatus(GameRoomStatus.FINISHED);
        room.setTurnDeadlineEpochMs(null);
        room.setWinner(winner);
        room.setWinReason(reason);
        if (winner == PlayerSlot.P1) {
            room.incrementScoreP1();
        } else if (winner == PlayerSlot.P2) {
            room.incrementScoreP2();
        } else if (reason == GameWinReason.DRAW) {
            room.incrementDraws();
        }
        if (room.player1() != null) {
            room.player1().setReady(false);
            room.player1().setRematchRequested(false);
        }
        if (room.player2() != null) {
            room.player2().setReady(false);
            room.player2().setRematchRequested(false);
        }
    }

    private void syncTimersAfterTransitionLocked(GameRoom room, GameEngine engine,
                                                 boolean forceTurnTimer, ScheduledTickRequest nextTick) {
        if (nextTick != null) {
            scheduleEngineTickLocked(room, engine, nextTick);
        }

        Object state = room.gameState();
        Long customDeadline = state == null ? null : engine.customDeadlineEpochMs(state);
        if (customDeadline != null) {
            if (forceTurnTimer || !customDeadline.equals(room.turnDeadlineEpochMs())) {
                scheduleTurnTimerAtLocked(room, engine, Instant.ofEpochMilli(customDeadline));
            }
            return;
        }

        PlayerSlot turn = state == null ? null : engine.currentTurn(state);
        if (turn != null) {
            if (forceTurnTimer) {
                Instant deadline = registry.clock().instant().plusSeconds(room.turnSeconds());
                scheduleTurnTimerAtLocked(room, engine, deadline);
            }
        } else {
            room.cancelTurnTimer();
            room.setTurnDeadlineEpochMs(null);
        }
    }

    private void scheduleTurnTimerAtLocked(GameRoom room, GameEngine engine, Instant deadline) {
        room.cancelTurnTimer();
        room.setTurnDeadlineEpochMs(deadline.toEpochMilli());
        if (scheduler == null) {
            return;
        }
        long expectedGen = room.nextTurnGeneration();
        ScheduledFuture<?> future = scheduler.schedule(
                () -> handleTurnTimeout(room, engine, expectedGen),
                deadline
        );
        room.setTurnTimerFuture(future);
    }

    private void scheduleEngineTickLocked(GameRoom room, GameEngine engine, ScheduledTickRequest tick) {
        room.cancelEngineTick();
        if (scheduler == null || tick == null) {
            return;
        }
        Instant runAt = registry.clock().instant().plusMillis(Math.max(0L, tick.delayMs()));
        ScheduledFuture<?> future = scheduler.schedule(
                () -> handleEngineTick(room, engine, tick.tickType(), tick.token()),
                runAt
        );
        room.setEngineTickFuture(future);
    }

    private void handleTurnTimeout(GameRoom room, GameEngine engine, long expectedGen) {
        OutboundDispatch dispatch = null;
        room.lock().lock();
        try {
            if (room.isClosed()
                    || room.status() != GameRoomStatus.PLAYING
                    || room.turnGeneration() != expectedGen
                    || room.gameState() == null) {
                return;
            }
            UUID previousHost = room.hostUserId();
            ActionResult result = engine.onTimeout(room.gameState(), registry.clock().instant());
            if (result.matchFinished()) {
                finishMatchLocked(room, result.winner(), result.winReason());
                cleanupDisconnectedSeatsLocked(room);
                room.incrementRevision();
                dispatch = captureDispatchLocked(room, engine, previousHost);
            } else if (result.stateChanged()) {
                syncTimersAfterTransitionLocked(room, engine, result.resetTurnTimer(), result.nextTick());
                room.incrementRevision();
                dispatch = captureDispatchLocked(room, engine, previousHost);
            }
        } finally {
            room.lock().unlock();
        }

        sendOutboundDispatch(dispatch);
    }

    private void handleEngineTick(GameRoom room, GameEngine engine, String tickType, long token) {
        OutboundDispatch dispatch = null;
        room.lock().lock();
        try {
            if (room.isClosed()
                    || room.status() != GameRoomStatus.PLAYING
                    || room.gameState() == null) {
                return;
            }
            UUID previousHost = room.hostUserId();
            ActionResult result = engine.onScheduledTick(room.gameState(), tickType, token, registry.clock().instant());
            if (result.matchFinished()) {
                finishMatchLocked(room, result.winner(), result.winReason());
                cleanupDisconnectedSeatsLocked(room);
                room.incrementRevision();
                dispatch = captureDispatchLocked(room, engine, previousHost);
            } else if (result.stateChanged()) {
                syncTimersAfterTransitionLocked(room, engine, result.resetTurnTimer(), result.nextTick());
                room.incrementRevision();
                dispatch = captureDispatchLocked(room, engine, previousHost);
            }
        } finally {
            room.lock().unlock();
        }

        sendOutboundDispatch(dispatch);
    }

    private void scheduleDisconnectForfeit(GameRoom room, GameEngine engine, PlayerSlot slot, UUID userId) {
        room.cancelDisconnectTimer(slot);
        if (scheduler == null) {
            return;
        }
        Instant deadline = registry.clock().instant().plus(DISCONNECT_GRACE_PERIOD);
        ScheduledFuture<?> future = scheduler.schedule(
                () -> handleDisconnectForfeit(room, engine, slot, userId),
                deadline
        );
        room.disconnectTimers().put(slot, future);
    }

    private void handleDisconnectForfeit(GameRoom room, GameEngine engine, PlayerSlot slot, UUID userId) {
        OutboundDispatch dispatch = null;
        room.lock().lock();
        try {
            if (room.isClosed() || room.status() != GameRoomStatus.PLAYING) {
                return;
            }
            SeatState seat = room.seatFor(slot);
            if (seat == null || !seat.userId().equals(userId) || seat.connected()) {
                return;
            }
            UUID previousHost = room.hostUserId();
            finishMatchLocked(room, slot.opposite(), GameWinReason.FORFEIT_DISCONNECT);
            cleanupDisconnectedSeatsLocked(room);
            room.incrementRevision();
            dispatch = captureDispatchLocked(room, engine, previousHost);
        } finally {
            room.lock().unlock();
        }

        sendOutboundDispatch(dispatch);
    }

    private void cleanupDisconnectedSeatsLocked(GameRoom room) {
        for (PlayerSlot slot : PlayerSlot.values()) {
            SeatState seat = room.seatFor(slot);
            if (seat == null || seat.connected()) {
                continue;
            }
            Participant participant = room.participants().get(seat.userId());
            if (participant == null || participant.sessions().isEmpty()) {
                room.participants().remove(seat.userId());
                room.setSeatFor(slot, null);
                migrateHostIfNeeded(room, seat.userId());
            }
        }
        if (room.participants().isEmpty()) {
            room.setEmptySince(registry.clock().instant());
        }
    }

    private static boolean bothPlayersReady(GameRoom room) {
        SeatState p1 = room.player1();
        SeatState p2 = room.player2();
        return p1 != null && p2 != null && p1.connected() && p2.connected() && p1.ready() && p2.ready();
    }

    private static void resetReadyFlags(GameRoom room) {
        if (room.player1() != null) {
            room.player1().setReady(false);
            room.player1().setRematchRequested(false);
        }
        if (room.player2() != null) {
            room.player2().setReady(false);
            room.player2().setRematchRequested(false);
        }
    }

    private static void migrateHostIfNeeded(GameRoom room, UUID departingUserId) {
        if (!departingUserId.equals(room.hostUserId())) {
            return;
        }
        SeatState next = room.player1() != null ? room.player1() : room.player2();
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

    private record PersonalDispatch(UUID userId, List<String> sessions, GameStateEvent event) {}
    private record OutboundDispatch(UUID roomId, GameStateEvent topicBroadcast, List<PersonalDispatch> personalDispatches) {}

    private OutboundDispatch captureDispatchLocked(GameRoom room, GameEngine engine, UUID previousHost) {
        if (room.isClosed()) {
            return null;
        }
        if (engine.hasHiddenState()) {
            List<PersonalDispatch> personals = new ArrayList<>(room.participants().size());
            for (Participant participant : room.participants().values()) {
                if (participant.sessions().isEmpty()) {
                    continue;
                }
                boolean showCode = "PUBLIC".equals(room.visibility()) || participant.userId().equals(room.hostUserId());
                GameStateEvent event = room.toStateEvent(engine, room.slotOf(participant.userId()), showCode);
                personals.add(new PersonalDispatch(participant.userId(), List.copyOf(participant.sessions()), event));
            }
            return new OutboundDispatch(room.id(), null, personals);
        }

        GameStateEvent broadcast = room.toStateEvent(engine, null, false);
        List<PersonalDispatch> personals = List.of();
        UUID newHostId = room.hostUserId();
        if (newHostId != null && !newHostId.equals(previousHost) && "PRIVATE".equals(room.visibility())) {
            Participant host = room.participants().get(newHostId);
            if (host != null && !host.sessions().isEmpty()) {
                personals = List.of(new PersonalDispatch(
                        newHostId,
                        List.copyOf(host.sessions()),
                        room.toStateEvent(engine, room.slotOf(newHostId), true)
                ));
            }
        }
        return new OutboundDispatch(room.id(), broadcast, personals);
    }

    private void sendOutboundDispatch(OutboundDispatch dispatch) {
        if (dispatch == null) {
            return;
        }
        if (dispatch.topicBroadcast() != null) {
            messaging.convertAndSend(stateTopic(dispatch.roomId()), dispatch.topicBroadcast());
        }
        for (PersonalDispatch personal : dispatch.personalDispatches()) {
            for (String sessionId : personal.sessions()) {
                sendToUserSession(personal.userId(), sessionId, personal.event());
            }
        }
    }

    // -------------------------------------------------------------------------
    // Helpers
    // -------------------------------------------------------------------------

    private GameRoom requireActiveRoom(UUID roomId) {
        GameRoom room = registry.getRoom(roomId);
        if (room == null || room.isClosed()) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Bàn chơi không tồn tại hoặc đã đóng");
        }
        return room;
    }

    private GameRoom requireJoinedRoom(String sessionId, UUID userId, UUID roomId) {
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
        GameRoom room = registry.getRoom(roomId);
        if (room == null || room.isClosed()) {
            sendError(userId, sessionId, roomId, null, "ROOM_NOT_FOUND", "Bàn chơi không tồn tại hoặc đã đóng.");
            return null;
        }
        return room;
    }

    private void sendError(UUID userId, String sessionId, UUID roomId, String clientActionId, String code, String message) {
        sendToUserSession(userId, sessionId, GameErrorEvent.of(roomId, clientActionId, code, message));
    }

    private void sendToUserSession(UUID userId, String sessionId, Object payload) {
        SimpMessageHeaderAccessor headers = SimpMessageHeaderAccessor.create(SimpMessageType.MESSAGE);
        headers.setSessionId(sessionId);
        headers.setLeaveMutable(true);
        messaging.convertAndSendToUser(userId.toString(), USER_GAME_QUEUE, payload, headers.getMessageHeaders());
    }

    private static String stateTopic(UUID roomId) {
        return "/topic/games/" + roomId + "/state";
    }

    private static String chatTopic(UUID roomId) {
        return "/topic/games/" + roomId + "/chat";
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
