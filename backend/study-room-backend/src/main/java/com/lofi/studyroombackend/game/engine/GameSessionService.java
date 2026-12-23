package com.lofi.studyroombackend.game.engine;

import com.fasterxml.jackson.databind.DeserializationFeature;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.lofi.studyroombackend.entity.UserEntity;
import com.lofi.studyroombackend.game.bot.BotDecision;
import com.lofi.studyroombackend.game.bot.BotDifficulty;
import com.lofi.studyroombackend.game.bot.GameBotCatalog;
import com.lofi.studyroombackend.game.bot.GameBotStrategy;
import com.lofi.studyroombackend.game.engine.GameRoomRegistry.ChatDedupKey;
import com.lofi.studyroombackend.game.engine.GameRoomRegistry.GameRoom;
import com.lofi.studyroombackend.game.engine.GameRoomRegistry.Participant;
import com.lofi.studyroombackend.game.engine.GameRoomRegistry.SeatState;
import com.lofi.studyroombackend.game.engine.GameRoomRegistry.SessionBinding;
import com.lofi.studyroombackend.game.engine.dto.CreateGameRoomRequest;
import com.lofi.studyroombackend.game.engine.dto.GameChatEvent;
import com.lofi.studyroombackend.game.engine.dto.GameChatMessage;
import com.lofi.studyroombackend.game.engine.dto.GameEmoteEvent;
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
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.ScheduledFuture;
import java.util.concurrent.ThreadLocalRandom;
import java.util.regex.Pattern;

@Service
public class GameSessionService {
    public static final Duration DISCONNECT_GRACE_PERIOD = Duration.ofSeconds(15);
    public static final Duration PRUNE_INTERVAL = Duration.ofSeconds(60);
    public static final int MAX_CHAT_CODEPOINTS = 200;
    public static final int MAX_RAW_PAYLOAD_BYTES = 8192;
    public static final Set<String> ALLOWED_EMOTES = Set.of("WAVE", "GG", "THINK", "SHOCK", "FIRE", "LAUGH");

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
    private final GameBotCatalog botCatalog;
    private final TaskScheduler botScheduler;

    @Autowired(required = false)
    private GameMaintenanceService maintenanceService;

    public GameSessionService(GameRoomRegistry registry,
                              GameEngineCatalog catalog,
                              UserRepository userRepository,
                              StompSecurityInterceptor security,
                              SimpMessagingTemplate messaging) {
        this(registry, catalog, userRepository, security, messaging, null, null, null);
    }

    public GameSessionService(GameRoomRegistry registry,
                              GameEngineCatalog catalog,
                              UserRepository userRepository,
                              StompSecurityInterceptor security,
                              SimpMessagingTemplate messaging,
                              ObjectProvider<TaskScheduler> schedulerProvider) {
        this(registry, catalog, userRepository, security, messaging, schedulerProvider, null, null);
    }

    @Autowired
    public GameSessionService(GameRoomRegistry registry,
                              GameEngineCatalog catalog,
                              UserRepository userRepository,
                              StompSecurityInterceptor security,
                              SimpMessagingTemplate messaging,
                              @Qualifier("gameTurnScheduler") ObjectProvider<TaskScheduler> schedulerProvider,
                              ObjectProvider<GameBotCatalog> botCatalogProvider,
                              @Qualifier("gameBotScheduler") ObjectProvider<TaskScheduler> botSchedulerProvider) {
        this.registry = registry;
        this.catalog = catalog;
        this.userRepository = userRepository;
        this.security = security;
        this.messaging = messaging;
        this.scheduler = schedulerProvider == null ? null : schedulerProvider.getIfAvailable();
        this.botCatalog = botCatalogProvider == null ? null : botCatalogProvider.getIfAvailable();
        this.botScheduler = botSchedulerProvider == null ? null : botSchedulerProvider.getIfAvailable();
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
        if (maintenanceService != null && maintenanceService.isDisabled(gameType.slug())) {
            String reason = maintenanceService.getReason(gameType.slug()).orElse("Đang bảo trì tạm thời.");
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE,
                    "Trò chơi " + engine.catalogEntry().name() + " đang bảo trì: " + reason);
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

        int roomMaxPlayers = entry.maxPlayers();
        if (config.get("maxPlayers") instanceof Number num) {
            int requested = num.intValue();
            roomMaxPlayers = Math.max(entry.minPlayers(), Math.min(entry.maxPlayers(), requested));
        }

        int botCount = request.getBotCount() == null ? 0 : request.getBotCount();
        if (botCount < 0 || botCount > roomMaxPlayers - 1) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "Số lượng Bot cần từ 0 đến " + (roomMaxPlayers - 1) + ".");
        }
        BotDifficulty botDifficulty = BotDifficulty.MEDIUM;
        if (botCount > 0) {
            if (botCatalog == null || !botCatalog.supports(gameType)) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Trò chơi này chưa hỗ trợ chế độ Bot.");
            }
            try {
                botDifficulty = BotDifficulty.fromString(request.getBotDifficulty());
            } catch (IllegalArgumentException ex) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, ex.getMessage());
            }
        }

        GameRoom room = registry.createRoom(gameType, entry.mode(), name, visibility, turnSeconds,
                config, userId, user.getDisplayName(), roomMaxPlayers);
        if (room == null) {
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "Hệ thống bàn chơi đang quá tải, vui lòng thử lại sau");
        }
        if (botCount > 0) {
            List<PlayerSlot> allowed = room.allowedSlots();
            room.lock().lock();
            try {
                for (int i = 0; i < botCount && i + 1 < allowed.size(); i++) {
                    PlayerSlot botSlot = allowed.get(i + 1);
                    room.setSeatFor(botSlot, SeatState.bot(botSlot, botDifficulty));
                }
            } finally {
                room.lock().unlock();
            }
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
                        && room.firstOpenSlot() != null;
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
                PlayerSlot openSlot = room.status() == GameRoomStatus.WAITING ? room.firstOpenSlot() : null;
                if (openSlot != null) {
                    room.setSeatFor(openSlot, new SeatState(userId, user.getDisplayName(), user.getAvatarKey(), true));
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
        List<BotJob> botJobs = List.of();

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
                if (room.status() == GameRoomStatus.PLAYING && room.gameState() != null) {
                    ActionResult elim = engine.onPlayerEliminated(room.gameState(), slot, GameWinReason.RESIGN, registry.clock().instant());
                    if (elim.matchFinished()) {
                        finishMatchLocked(room, elim.winner(), elim.winReason());
                        room.setSeatFor(slot, null);
                        resetReadyFlags(room);
                        cleanupDisconnectedSeatsLocked(room);
                    } else {
                        SeatState departing = room.seatFor(slot);
                        if (departing != null) {
                            departing.setConnected(false);
                        }
                        if (elim.stateChanged()) {
                            syncTimersAfterTransitionLocked(room, engine, elim.resetTurnTimer(), elim.nextTick());
                        }
                    }
                } else {
                    room.setSeatFor(slot, null);
                    resetReadyFlags(room);
                    cleanupDisconnectedSeatsLocked(room);
                }
            } else {
                room.spectators().remove(userId);
            }

            migrateHostIfNeeded(room, userId);
            if (room.participants().isEmpty() && room.hasEverJoined()) {
                registry.closeRoom(room);
                return;
            }
            if (!room.hasConnectedHuman()) {
                room.cancelAllTimers();
            } else if (room.status() == GameRoomStatus.PLAYING) {
                botJobs = prepareBotJobsLocked(room, engine);
            }
            room.incrementRevision();
            dispatch = captureDispatchLocked(room, engine, previousHost);
        } finally {
            room.lock().unlock();
        }

        sendOutboundDispatch(dispatch);
        scheduleBotJobs(botJobs);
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
            case "P3" -> PlayerSlot.P3;
            case "P4" -> PlayerSlot.P4;
            case "P5" -> PlayerSlot.P5;
            case "P6" -> PlayerSlot.P6;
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
                if (!room.allowedSlots().contains(desiredSlot)) {
                    sendError(userId, sessionId, roomId, null, "INVALID_SEAT", "Bàn này không có vị trí ghế " + desiredSlot.name() + ".");
                    return;
                }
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
        List<BotJob> botJobs = List.of();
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

            if (allSeatedPlayersReady(room, engine)) {
                startMatchLocked(room, engine);
                botJobs = prepareBotJobsLocked(room, engine);
            } else {
                room.incrementRevision();
            }
            dispatch = captureDispatchLocked(room, engine, room.hostUserId());
        } finally {
            room.lock().unlock();
        }

        sendOutboundDispatch(dispatch);
        scheduleBotJobs(botJobs);
    }

    public void addBot(String sessionId, UUID userId, UUID roomId, String rawSlot, String rawDifficulty) {
        GameRoom room = requireJoinedRoom(sessionId, userId, roomId);
        if (room == null) return;
        GameEngine engine = catalog.get(room.gameType());
        if (engine == null) return;

        if (botCatalog == null || !botCatalog.supports(room.gameType())) {
            sendError(userId, sessionId, roomId, null, "BOT_UNSUPPORTED", "Trò chơi này chưa hỗ trợ thêm Bot.");
            return;
        }
        BotDifficulty difficulty;
        try {
            difficulty = BotDifficulty.fromString(rawDifficulty);
        } catch (IllegalArgumentException ex) {
            sendError(userId, sessionId, roomId, null, "INVALID_DIFFICULTY", ex.getMessage());
            return;
        }

        OutboundDispatch dispatch = null;
        room.lock().lock();
        try {
            if (room.isClosed()) {
                sendError(userId, sessionId, roomId, null, "ROOM_NOT_FOUND", "Bàn chơi đã đóng.");
                return;
            }
            if (!userId.equals(room.hostUserId())) {
                sendError(userId, sessionId, roomId, null, "FORBIDDEN", "Chỉ chủ bàn mới có thể thêm hoặc chỉnh Bot.");
                return;
            }
            if (room.status() == GameRoomStatus.PLAYING) {
                sendError(userId, sessionId, roomId, null, "MATCH_IN_PROGRESS", "Không thể chỉnh Bot khi ván đấu đang diễn ra.");
                return;
            }
            PlayerSlot targetSlot = (rawSlot == null || rawSlot.isBlank())
                    ? room.firstOpenSlot()
                    : parseSeatSlot(rawSlot);
            if (targetSlot == null || !room.allowedSlots().contains(targetSlot)) {
                sendError(userId, sessionId, roomId, null, "INVALID_SEAT", "Không còn ghế trống phù hợp để thêm Bot.");
                return;
            }
            SeatState existing = room.seatFor(targetSlot);
            if (existing != null && !existing.bot()) {
                sendError(userId, sessionId, roomId, null, "SEAT_TAKEN", "Ghế này đã có người chơi thật.");
                return;
            }
            if (existing == null) {
                int occupiedAfter = room.occupiedSlots().size() + 1;
                if (!room.hasHumanSeated() && occupiedAfter >= room.allowedSlots().size()) {
                    sendError(userId, sessionId, roomId, null, "HUMAN_REQUIRED", "Bàn chơi cần giữ ít nhất 1 chỗ cho người thật.");
                    return;
                }
                room.setSeatFor(targetSlot, SeatState.bot(targetSlot, difficulty));
            } else {
                existing.setBotDifficulty(difficulty);
            }
            if (room.status() == GameRoomStatus.FINISHED) {
                room.setStatus(GameRoomStatus.WAITING);
                room.resetMatchState(null);
                resetReadyFlags(room);
            }
            room.incrementRevision();
            dispatch = captureDispatchLocked(room, engine, room.hostUserId());
        } finally {
            room.lock().unlock();
        }
        sendOutboundDispatch(dispatch);
    }

    public void removeBot(String sessionId, UUID userId, UUID roomId, String rawSlot) {
        GameRoom room = requireJoinedRoom(sessionId, userId, roomId);
        if (room == null) return;
        GameEngine engine = catalog.get(room.gameType());
        if (engine == null) return;

        PlayerSlot targetSlot = parseSeatSlot(rawSlot);
        if (targetSlot == null) {
            sendError(userId, sessionId, roomId, null, "INVALID_SEAT", "Vị trí ghế Bot không hợp lệ.");
            return;
        }

        OutboundDispatch dispatch = null;
        room.lock().lock();
        try {
            if (room.isClosed()) {
                sendError(userId, sessionId, roomId, null, "ROOM_NOT_FOUND", "Bàn chơi đã đóng.");
                return;
            }
            if (!userId.equals(room.hostUserId())) {
                sendError(userId, sessionId, roomId, null, "FORBIDDEN", "Chỉ chủ bàn mới có thể gỡ Bot.");
                return;
            }
            if (room.status() == GameRoomStatus.PLAYING) {
                sendError(userId, sessionId, roomId, null, "MATCH_IN_PROGRESS", "Không thể gỡ Bot khi ván đấu đang diễn ra.");
                return;
            }
            SeatState seat = room.seatFor(targetSlot);
            if (seat == null || !seat.bot()) {
                sendError(userId, sessionId, roomId, null, "NOT_A_BOT", "Ghế này không có Bot.");
                return;
            }
            room.cancelBotTimer(targetSlot);
            room.setSeatFor(targetSlot, null);
            if (room.status() == GameRoomStatus.FINISHED) {
                room.setStatus(GameRoomStatus.WAITING);
                room.resetMatchState(null);
                resetReadyFlags(room);
            }
            room.incrementRevision();
            dispatch = captureDispatchLocked(room, engine, room.hostUserId());
        } finally {
            room.lock().unlock();
        }
        sendOutboundDispatch(dispatch);
    }

    private static PlayerSlot parseSeatSlot(String rawSeat) {
        if (rawSeat == null) return null;
        return switch (rawSeat.trim().toUpperCase(Locale.ROOT)) {
            case "P1", "X" -> PlayerSlot.P1;
            case "P2", "O" -> PlayerSlot.P2;
            case "P3" -> PlayerSlot.P3;
            case "P4" -> PlayerSlot.P4;
            case "P5" -> PlayerSlot.P5;
            case "P6" -> PlayerSlot.P6;
            default -> null;
        };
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
        List<BotJob> botJobs = List.of();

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
                    botJobs = prepareBotJobsLocked(room, engine);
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
        scheduleBotJobs(botJobs);
    }

    public void resign(String sessionId, UUID userId, UUID roomId) {
        GameRoom room = requireJoinedRoom(sessionId, userId, roomId);
        if (room == null) return;
        GameEngine engine = catalog.get(room.gameType());
        if (engine == null) return;

        OutboundDispatch dispatch = null;
        List<BotJob> botJobs = List.of();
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
            ActionResult elim = engine.onPlayerEliminated(room.gameState(), slot, GameWinReason.RESIGN, registry.clock().instant());
            if (elim.matchFinished()) {
                finishMatchLocked(room, elim.winner(), elim.winReason());
                cleanupDisconnectedSeatsLocked(room);
            } else if (elim.stateChanged()) {
                syncTimersAfterTransitionLocked(room, engine, elim.resetTurnTimer(), elim.nextTick());
                botJobs = prepareBotJobsLocked(room, engine);
            }
            room.incrementRevision();
            dispatch = captureDispatchLocked(room, engine, previousHost);
        } finally {
            room.lock().unlock();
        }

        sendOutboundDispatch(dispatch);
        scheduleBotJobs(botJobs);
    }

    public void requestRematch(String sessionId, UUID userId, UUID roomId) {
        GameRoom room = requireJoinedRoom(sessionId, userId, roomId);
        if (room == null) return;
        GameEngine engine = catalog.get(room.gameType());
        if (engine == null) return;

        OutboundDispatch dispatch = null;
        List<BotJob> botJobs = List.of();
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

            List<PlayerSlot> occupied = room.occupiedSlots();
            boolean allRematch = occupied.size() >= engine.catalogEntry().minPlayers() && room.hasConnectedHuman();
            for (PlayerSlot s : occupied) {
                SeatState st = room.seatFor(s);
                if (st == null || !st.connected() || (!st.bot() && !st.rematchRequested())) {
                    allRematch = false;
                    break;
                }
            }
            if (allRematch) {
                int idx = occupied.indexOf(room.startingSlot());
                PlayerSlot nextStart = occupied.get((idx + 1) % occupied.size());
                room.setStartingSlot(nextStart);
                startMatchLocked(room, engine);
                botJobs = prepareBotJobsLocked(room, engine);
            } else {
                room.incrementRevision();
            }
            dispatch = captureDispatchLocked(room, engine, room.hostUserId());
        } finally {
            room.lock().unlock();
        }

        sendOutboundDispatch(dispatch);
        scheduleBotJobs(botJobs);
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

    public void sendEmote(String sessionId, UUID userId, UUID roomId, String rawEmoteCode) {
        GameRoom room = requireJoinedRoom(sessionId, userId, roomId);
        if (room == null) return;

        String emoteCode = rawEmoteCode == null ? "" : rawEmoteCode.trim().toUpperCase(Locale.ROOT);
        if (!ALLOWED_EMOTES.contains(emoteCode)) {
            sendError(userId, sessionId, roomId, null, "INVALID_EMOTE", "Biểu cảm không hợp lệ.");
            return;
        }

        GameEmoteEvent event;
        room.lock().lock();
        try {
            if (room.isClosed()) {
                return;
            }
            Participant participant = room.participants().get(userId);
            if (participant == null) {
                sendError(userId, sessionId, roomId, null, "NOT_JOINED", "Bạn chưa vào bàn chơi.");
                return;
            }
            Instant now = registry.clock().instant();
            Instant last = room.emoteLastSent().get(userId);
            if (last != null && last.plus(GameRoomRegistry.EMOTE_COOLDOWN).isAfter(now)) {
                sendError(userId, sessionId, roomId, null, "EMOTE_RATE_LIMITED", "Bạn thả biểu cảm quá nhanh.");
                return;
            }
            room.emoteLastSent().put(userId, now);
            PlayerSlot slot = room.slotOf(userId);
            event = GameEmoteEvent.of(
                    roomId,
                    userId,
                    slot == null ? null : slot.name(),
                    participant.displayName(),
                    emoteCode,
                    now
            );
        } finally {
            room.lock().unlock();
        }

        messaging.convertAndSend(chatTopic(roomId), event);
        sendToUserSession(userId, sessionId, event);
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
        List<PlayerSlot> activeSlots = room.occupiedSlots();
        if (!activeSlots.isEmpty() && !activeSlots.contains(room.startingSlot())) {
            room.setStartingSlot(activeSlots.get(0));
        }
        Object initial = engine.createInitialState(startConfig, activeSlots, room.startingSlot(), now);
        room.resetMatchState(initial);
        room.setStatus(GameRoomStatus.PLAYING);
        for (PlayerSlot slot : room.allowedSlots()) {
            SeatState seat = room.seatFor(slot);
            if (seat != null) {
                seat.setReady(true);
                seat.setRematchRequested(seat.bot());
            }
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
        if (winner != null) {
            room.incrementScore(winner);
        } else if (reason == GameWinReason.DRAW) {
            room.incrementDraws();
        }
        resetReadyFlags(room);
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
        List<BotJob> botJobs = List.of();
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
                botJobs = prepareBotJobsLocked(room, engine);
                dispatch = captureDispatchLocked(room, engine, previousHost);
            }
        } finally {
            room.lock().unlock();
        }

        sendOutboundDispatch(dispatch);
        scheduleBotJobs(botJobs);
    }

    private void handleEngineTick(GameRoom room, GameEngine engine, String tickType, long token) {
        OutboundDispatch dispatch = null;
        List<BotJob> botJobs = List.of();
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
                botJobs = prepareBotJobsLocked(room, engine);
                dispatch = captureDispatchLocked(room, engine, previousHost);
            }
        } finally {
            room.lock().unlock();
        }

        sendOutboundDispatch(dispatch);
        scheduleBotJobs(botJobs);
    }

    // -------------------------------------------------------------------------
    // Lock-free Bot AI Orchestration
    // -------------------------------------------------------------------------

    private record BotJob(
            GameRoom room,
            GameEngine engine,
            GameBotStrategy strategy,
            PlayerSlot botSlot,
            BotDifficulty difficulty,
            long expectedRevision,
            boolean turnBased,
            Map<String, Object> publicView,
            Map<String, Object> memory
    ) {}

    private TaskScheduler effectiveBotScheduler() {
        return botScheduler != null ? botScheduler : scheduler;
    }

    private List<BotJob> prepareBotJobsLocked(GameRoom room, GameEngine engine) {
        if (botCatalog == null || effectiveBotScheduler() == null) {
            return List.of();
        }
        if (room.isClosed() || room.status() != GameRoomStatus.PLAYING || room.gameState() == null || !room.hasConnectedHuman()) {
            room.cancelAllBotTimers();
            return List.of();
        }
        GameBotStrategy strategy = botCatalog.get(room.gameType());
        if (strategy == null) {
            return List.of();
        }
        List<PlayerSlot> bots = room.botSlots();
        if (bots.isEmpty()) {
            return List.of();
        }

        boolean isTurnBased = room.mode() == GameMode.TURN_BASED;
        PlayerSlot turn = engine.currentTurn(room.gameState());
        List<BotJob> jobs = new ArrayList<>();
        for (PlayerSlot botSlot : bots) {
            SeatState seat = room.seatFor(botSlot);
            if (seat == null || !seat.bot()) continue;

            if (isTurnBased) {
                Map<String, Object> preview = engine.toPublicView(room.gameState(), botSlot);
                Object phaseObj = preview.get("phase");
                boolean isSetup = "SETUP".equals(phaseObj);
                boolean botReadyKey = botSlot == PlayerSlot.P1
                        ? Boolean.TRUE.equals(preview.get("p1Ready"))
                        : Boolean.TRUE.equals(preview.get("p2Ready"));
                boolean shouldAct = (turn == botSlot) || (isSetup && !botReadyKey);
                if (!shouldAct) {
                    room.cancelBotTimer(botSlot);
                    continue;
                }
                jobs.add(new BotJob(
                        room,
                        engine,
                        strategy,
                        botSlot,
                        seat.botDifficulty(),
                        room.revision(),
                        true,
                        preview,
                        room.botMemory(botSlot)
                ));
            } else {
                Map<String, Object> preview = engine.toPublicView(room.gameState(), botSlot);
                jobs.add(new BotJob(
                        room,
                        engine,
                        strategy,
                        botSlot,
                        seat.botDifficulty(),
                        room.revision(),
                        false,
                        preview,
                        room.botMemory(botSlot)
                ));
            }
        }
        return jobs;
    }

    private void scheduleBotJobs(List<BotJob> jobs) {
        if (jobs == null || jobs.isEmpty()) {
            return;
        }
        TaskScheduler exec = effectiveBotScheduler();
        if (exec == null) {
            return;
        }
        for (BotJob job : jobs) {
            Optional<BotDecision> decisionOpt;
            try {
                decisionOpt = job.strategy().decide(
                        job.publicView(),
                        job.botSlot(),
                        job.difficulty(),
                        job.memory(),
                        ThreadLocalRandom.current()
                );
            } catch (Exception ignored) {
                continue;
            }
            if (decisionOpt.isEmpty()) {
                continue;
            }
            BotDecision decision = decisionOpt.get();
            Instant runAt = registry.clock().instant().plusMillis(Math.max(80L, decision.delayMs()));
            job.room().lock().lock();
            try {
                if (job.room().isClosed() || job.room().status() != GameRoomStatus.PLAYING) {
                    continue;
                }
                ScheduledFuture<?> future = exec.schedule(
                        () -> executeBotAction(job, decision),
                        runAt
                );
                job.room().setBotTimer(job.botSlot(), future);
            } finally {
                job.room().lock().unlock();
            }
        }
    }

    private void executeBotAction(BotJob job, BotDecision decision) {
        GameRoom room = job.room();
        GameEngine engine = job.engine();
        OutboundDispatch dispatch = null;
        List<BotJob> nextJobs = List.of();

        room.lock().lock();
        try {
            if (room.isClosed()
                    || room.status() != GameRoomStatus.PLAYING
                    || room.gameState() == null
                    || !room.hasConnectedHuman()) {
                return;
            }
            SeatState seat = room.seatFor(job.botSlot());
            if (seat == null || !seat.bot()) {
                return;
            }
            if (job.turnBased() && room.revision() != job.expectedRevision()) {
                return;
            }

            UUID previousHost = room.hostUserId();
            ActionResult result = engine.applyAction(
                    room.gameState(),
                    job.botSlot(),
                    decision.actionType(),
                    decision.payload(),
                    registry.clock().instant()
            );
            if (!result.accepted()) {
                return;
            }
            if (result.matchFinished()) {
                finishMatchLocked(room, result.winner(), result.winReason());
                cleanupDisconnectedSeatsLocked(room);
                room.incrementRevision();
                dispatch = captureDispatchLocked(room, engine, previousHost);
            } else if (result.stateChanged()) {
                syncTimersAfterTransitionLocked(room, engine, result.resetTurnTimer(), result.nextTick());
                room.incrementRevision();
                nextJobs = prepareBotJobsLocked(room, engine);
                dispatch = captureDispatchLocked(room, engine, previousHost);
            }
        } finally {
            room.lock().unlock();
        }

        sendOutboundDispatch(dispatch);
        scheduleBotJobs(nextJobs);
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
        List<BotJob> botJobs = List.of();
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
            ActionResult elim = engine.onPlayerEliminated(room.gameState(), slot, GameWinReason.FORFEIT_DISCONNECT, registry.clock().instant());
            if (elim.matchFinished()) {
                finishMatchLocked(room, elim.winner(), elim.winReason());
                cleanupDisconnectedSeatsLocked(room);
            } else if (elim.stateChanged()) {
                syncTimersAfterTransitionLocked(room, engine, elim.resetTurnTimer(), elim.nextTick());
                if (room.hasConnectedHuman()) {
                    botJobs = prepareBotJobsLocked(room, engine);
                } else {
                    room.cancelAllTimers();
                }
            }
            room.incrementRevision();
            dispatch = captureDispatchLocked(room, engine, previousHost);
        } finally {
            room.lock().unlock();
        }

        sendOutboundDispatch(dispatch);
        scheduleBotJobs(botJobs);
    }

    private void cleanupDisconnectedSeatsLocked(GameRoom room) {
        for (PlayerSlot slot : room.allowedSlots()) {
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

    private static boolean allSeatedPlayersReady(GameRoom room, GameEngine engine) {
        List<PlayerSlot> occupied = room.occupiedSlots();
        if (occupied.size() < engine.catalogEntry().minPlayers() || !room.hasConnectedHuman()) {
            return false;
        }
        for (PlayerSlot slot : occupied) {
            SeatState seat = room.seatFor(slot);
            if (seat == null || !seat.connected() || !seat.ready()) {
                return false;
            }
        }
        return true;
    }

    private static void resetReadyFlags(GameRoom room) {
        for (PlayerSlot slot : room.allowedSlots()) {
            SeatState seat = room.seatFor(slot);
            if (seat == null) {
                continue;
            }
            if (seat.bot()) {
                seat.setReady(true);
                seat.setRematchRequested(true);
            } else {
                seat.setReady(false);
                seat.setRematchRequested(false);
            }
        }
    }

    private static void migrateHostIfNeeded(GameRoom room, UUID departingUserId) {
        if (!departingUserId.equals(room.hostUserId())) {
            return;
        }
        for (PlayerSlot slot : room.allowedSlots()) {
            SeatState next = room.seatFor(slot);
            if (next != null && !next.bot()) {
                room.setHost(next.userId(), next.displayName());
                return;
            }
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

    public record AdminLiveGameRoom(
            UUID id,
            String gameKey,
            String gameName,
            String name,
            String visibility,
            String inviteCode,
            String status,
            UUID hostUserId,
            String hostDisplayName,
            int seatedCount,
            int botCount,
            int maxPlayers,
            int spectatorCount,
            int participantCount,
            Instant createdAt
    ) {}

    public List<AdminLiveGameRoom> listAllRoomsForAdmin() {
        return registry.listAllActiveRooms().stream()
                .map(room -> {
                    room.lock().lock();
                    try {
                        if (room.isClosed()) {
                            return null;
                        }
                        GameRoomSummaryResponse summary = room.toSummary(true);
                        int bots = 0;
                        for (PlayerSlot slot : room.allowedSlots()) {
                            SeatState s = room.seatFor(slot);
                            if (s != null && s.bot()) {
                                bots++;
                            }
                        }
                        GameEngine engine = catalog.get(room.gameType());
                        String gameName = engine == null ? room.gameType().slug() : engine.catalogEntry().name();
                        return new AdminLiveGameRoom(
                                room.id(),
                                room.gameType().slug(),
                                gameName,
                                room.name(),
                                room.visibility(),
                                room.inviteCode(),
                                room.status().name(),
                                room.hostUserId(),
                                summary.hostDisplayName(),
                                room.occupiedSlots().size(),
                                bots,
                                room.maxPlayers(),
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
        GameRoom room = registry.getRoom(roomId);
        if (room == null) {
            return false;
        }
        String safeReason = (reason == null || reason.isBlank())
                ? "Phòng chơi đã được quản trị viên đóng."
                : reason.trim();
        List<Map.Entry<UUID, Set<String>>> targets = new ArrayList<>();
        room.lock().lock();
        try {
            if (room.isClosed()) {
                return false;
            }
            for (Participant p : room.participants().values()) {
                targets.add(Map.entry(p.userId(), Set.copyOf(p.sessions())));
            }
            registry.closeRoom(room);
            for (Map.Entry<UUID, Set<String>> target : targets) {
                for (String sid : target.getValue()) {
                    registry.unbindSession(sid);
                }
            }
        } finally {
            room.lock().unlock();
        }
        GameErrorEvent err = GameErrorEvent.of(roomId, null, "ROOM_CLOSED_BY_ADMIN", safeReason);
        for (Map.Entry<UUID, Set<String>> target : targets) {
            for (String sid : target.getValue()) {
                sendGameErrorToSession(target.getKey(), sid, err);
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
        int closedOrAffected = 0;
        for (GameRoom room : registry.listAllActiveRooms()) {
            Set<String> removedSessions = null;
            boolean shouldClose = false;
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
                for (PlayerSlot slot : room.allowedSlots()) {
                    SeatState seat = room.seatFor(slot);
                    if (seat != null && userId.equals(seat.userId())) {
                        room.setSeatFor(slot, null);
                    }
                }
                closedOrAffected++;
                if (room.participants().isEmpty()) {
                    shouldClose = true;
                    registry.closeRoom(room);
                } else {
                    if (userId.equals(room.hostUserId())) {
                        Participant nextHost = room.participants().values().iterator().next();
                        room.setHost(nextHost.userId(), nextHost.displayName());
                    }
                    room.incrementRevision();
                    GameEngine engine = catalog.get(room.gameType());
                    if (engine != null) {
                        messaging.convertAndSend("/topic/games/" + room.id() + "/state",
                                room.toStateEvent(engine, null, false));
                    }
                }
            } finally {
                room.lock().unlock();
            }
            if (removedSessions != null) {
                GameErrorEvent err = GameErrorEvent.of(room.id(), null, "ACCOUNT_SUSPENDED", safeReason);
                for (String sid : removedSessions) {
                    sendGameErrorToSession(userId, sid, err);
                }
            }
            if (shouldClose) {
                // Already closed under lock.
            }
        }
        return closedOrAffected;
    }

    private void sendGameErrorToSession(UUID userId, String sessionId, GameErrorEvent event) {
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
