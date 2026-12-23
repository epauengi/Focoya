package com.lofi.studyroombackend.game.engine;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import org.hibernate.annotations.UpdateTimestamp;

import java.time.Instant;

@Entity
@Table(name = "game_maintenance_states")
@Getter
@Setter
@NoArgsConstructor
public class GameMaintenanceEntity {

    @Id
    @Column(name = "game_key", nullable = false, length = 40)
    private String gameKey;

    @Column(nullable = false, columnDefinition = "boolean not null default false")
    private boolean disabled = false;

    @Column(length = 200)
    private String reason;

    @UpdateTimestamp
    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    public GameMaintenanceEntity(String gameKey, boolean disabled, String reason) {
        this.gameKey = gameKey;
        this.disabled = disabled;
        this.reason = reason;
    }
}
