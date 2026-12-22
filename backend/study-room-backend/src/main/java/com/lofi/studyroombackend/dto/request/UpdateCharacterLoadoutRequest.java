package com.lofi.studyroombackend.dto.request;

import com.lofi.studyroombackend.entity.enums.CharacterBaseStyle;
import com.lofi.studyroombackend.entity.enums.CharacterGender;
import com.lofi.studyroombackend.entity.enums.CharacterMode;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

@Getter
@Setter
@NoArgsConstructor
public class UpdateCharacterLoadoutRequest {

    private CharacterMode mode;

    @Pattern(regexp = "^[a-z0-9_]{2,40}$", message = "Mã nhân vật không hợp lệ")
    private String activePresetCode;

    private CharacterGender baseGender;

    private CharacterBaseStyle baseStyle;

    @Pattern(regexp = "^p[0-9]{1,2}$", message = "Mã tông màu không hợp lệ")
    private String bodyToneCode;

    @Pattern(regexp = "^h[0-9]{1,2}$", message = "Mã mũ/tóc không hợp lệ")
    private String headgearCode;

    @Pattern(regexp = "^o[0-9]{1,2}$", message = "Mã trang phục không hợp lệ")
    private String outfitCode;

    @Pattern(regexp = "^a[0-9]{1,2}$", message = "Mã phụ kiện không hợp lệ")
    private String accessoryCode;

    @Pattern(regexp = "^u[0-9]{1,2}$", message = "Mã hào quang không hợp lệ")
    private String auraCode;

    @Pattern(regexp = "^f[0-9]{1,2}$", message = "Mã khung avatar không hợp lệ")
    private String frameCode;

    @Size(max = 60, message = "Đường dẫn nền không hợp lệ")
    private String stageSceneKey;
}
