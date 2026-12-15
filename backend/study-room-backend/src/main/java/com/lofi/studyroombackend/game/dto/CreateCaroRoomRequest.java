package com.lofi.studyroombackend.game.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import lombok.Getter;
import lombok.Setter;

@Getter
@Setter
public class CreateCaroRoomRequest {

    @NotBlank(message = "Tên bàn không được để trống")
    @Size(max = 60, message = "Tên bàn tối đa 60 ký tự")
    private String name;

    @Pattern(regexp = "PUBLIC|PRIVATE", message = "Chế độ phòng phải là PUBLIC hoặc PRIVATE")
    private String visibility = "PUBLIC";

    @Pattern(regexp = "VN_BLOCK_TWO_ENDS|FREE_FIVE", message = "Luật chơi không hợp lệ")
    private String rule = "VN_BLOCK_TWO_ENDS";

    private Integer turnSeconds = 30;
}
