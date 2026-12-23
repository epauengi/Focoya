package com.lofi.studyroombackend.game.engine;

import org.springframework.data.jpa.repository.JpaRepository;

public interface GameMaintenanceRepository extends JpaRepository<GameMaintenanceEntity, String> {
}
