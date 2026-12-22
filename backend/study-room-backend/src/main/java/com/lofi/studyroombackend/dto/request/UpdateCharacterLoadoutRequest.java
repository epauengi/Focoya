package com.lofi.studyroombackend.dto.request;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

@Getter
@Setter
@NoArgsConstructor
public class UpdateCharacterLoadoutRequest {

    @NotBlank(message = "Tông màu không được để trống")
    @Pattern(regexp = "^p[0-9]{1,2}$", message = "Mã tông màu không hợp lệ")
    private String bodyToneCode;

    @NotBlank(message = "Mũ/tóc không được để trống")
    @Pattern(regexp = "^h[0-9]{1,2}$", message = "Mã mũ/tóc không hợp lệ")
    private String headgearCode;

    @NotBlank(message = "Trang phục không được để trống")
    @Pattern(regexp = "^o[0-9]{1,2}$", message = "Mã trang phục không hợp lệ")
    private String outfitCode;

    @NotBlank(message = "Phụ kiện không được để trống")
    @Pattern(regexp = "^a[0-9]{1,2}$", message = "Mã phụ kiện không hợp lệ")
    private String accessoryCode;

    @NotBlank(message = "Hào quang không được để trống")
    @Pattern(regexp = "^u[0-9]{1,2}$", message = "Mã hào quang không hợp lệ")
    private String auraCode;

    @Pattern(regexp = "^f[0-9]{1,2}$", message = "Mã khung avatar không hợp lệ")
    private String frameCode;

    @Size(max = 60, message = "Đường dẫn nền không hợp lệ")
    private String stageSceneKey;
}
