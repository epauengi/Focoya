package com.lofi.studyroombackend.game.engine;

import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;

import java.util.Collections;
import java.util.HashMap;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ConcurrentMap;

@Service
public class GameMaintenanceService {

    private final GameMaintenanceRepository repository;
    private final ConcurrentMap<String, GameMaintenanceEntity> cache = new ConcurrentHashMap<>();
    private volatile boolean loaded = false;

    @Autowired
    public GameMaintenanceService(ObjectProvider<GameMaintenanceRepository> repositoryProvider) {
        this.repository = repositoryProvider == null ? null : repositoryProvider.getIfAvailable();
    }

    public GameMaintenanceService(GameMaintenanceRepository repository) {
        this.repository = repository;
    }

    private void ensureLoaded() {
        if (loaded || repository == null) {
            return;
        }
        synchronized (this) {
            if (!loaded) {
                cache.clear();
                for (GameMaintenanceEntity entity : repository.findAll()) {
                    cache.put(normalizeKey(entity.getGameKey()), entity);
                }
                loaded = true;
            }
        }
    }

    public boolean isDisabled(String gameKey) {
        if (gameKey == null || gameKey.isBlank()) {
            return false;
        }
        ensureLoaded();
        GameMaintenanceEntity state = cache.get(normalizeKey(gameKey));
        return state != null && state.isDisabled();
    }

    public Optional<String> getReason(String gameKey) {
        if (gameKey == null || gameKey.isBlank()) {
            return Optional.empty();
        }
        ensureLoaded();
        GameMaintenanceEntity state = cache.get(normalizeKey(gameKey));
        if (state == null || !state.isDisabled() || state.getReason() == null || state.getReason().isBlank()) {
            return Optional.empty();
        }
        return Optional.of(state.getReason());
    }

    public Map<String, GameMaintenanceEntity> getAllStates() {
        ensureLoaded();
        return Collections.unmodifiableMap(new HashMap<>(cache));
    }

    public GameMaintenanceEntity setMaintenance(String gameKey, boolean disabled, String reason) {
        String key = normalizeKey(gameKey);
        String trimmedReason = (reason == null || reason.isBlank()) ? null : reason.trim();
        GameMaintenanceEntity entity = (repository == null
                ? Optional.<GameMaintenanceEntity>empty()
                : repository.findById(key))
                .orElseGet(() -> new GameMaintenanceEntity(key, disabled, trimmedReason));
        entity.setDisabled(disabled);
        entity.setReason(trimmedReason);
        if (repository != null) {
            entity = repository.save(entity);
        }
        cache.put(key, entity);
        loaded = true;
        return entity;
    }

    private static String normalizeKey(String raw) {
        return raw.trim().toLowerCase(Locale.ROOT);
    }
}
