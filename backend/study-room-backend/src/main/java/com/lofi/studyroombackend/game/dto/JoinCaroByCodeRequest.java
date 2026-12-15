package com.lofi.studyroombackend.game.dto;

import jakarta.validation.constraints.NotBlank;
import lombok.Getter;
import lombok.Setter;

@Getter
@Setter
public class JoinCaroByCodeRequest {

    @NotBlank(message = "Mã bàn không được để trống")
    private String inviteCode;
}
