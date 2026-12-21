package com.lofi.studyroombackend.game.engine.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import lombok.Getter;
import lombok.Setter;

import java.util.Map;

@Getter
@Setter
public class CreateGameRoomRequest {

    @NotBlank(message = "Vui lòng chọn loại trò chơi")
    private String gameType;

    @NotBlank(message = "Tên bàn không được để trống")
    @Size(max = 60, message = "Tên bàn tối đa 60 ký tự")
    private String name;

    @Pattern(regexp = "PUBLIC|PRIVATE", message = "Chế độ phòng phải là PUBLIC hoặc PRIVATE")
    private String visibility = "PUBLIC";

    private Integer turnSeconds;

    private Map<String, Object> config;

    private Integer botCount;

    private String botDifficulty;
}
