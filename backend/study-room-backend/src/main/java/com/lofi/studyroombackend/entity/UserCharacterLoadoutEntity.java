package com.lofi.studyroombackend.entity;

import com.lofi.studyroombackend.entity.enums.CharacterBaseStyle;
import com.lofi.studyroombackend.entity.enums.CharacterGender;
import com.lofi.studyroombackend.entity.enums.CharacterMode;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.OneToOne;
import jakarta.persistence.Table;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import org.hibernate.annotations.OnDelete;
import org.hibernate.annotations.OnDeleteAction;
import org.hibernate.annotations.UpdateTimestamp;

import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "user_character_loadouts")
@Getter
@Setter
@NoArgsConstructor
public class UserCharacterLoadoutEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @OneToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "user_id", nullable = false, unique = true)
    @OnDelete(action = OnDeleteAction.CASCADE)
    private UserEntity user;

    @Enumerated(EnumType.STRING)
    @Column(name = "mode", length = 16)
    private CharacterMode mode = CharacterMode.CUSTOM;

    @Column(name = "active_preset_code", length = 40)
    private String activePresetCode;

    @Enumerated(EnumType.STRING)
    @Column(name = "base_gender", length = 12)
    private CharacterGender baseGender = CharacterGender.FEMALE;

    @Enumerated(EnumType.STRING)
    @Column(name = "base_style", length = 16)
    private CharacterBaseStyle baseStyle = CharacterBaseStyle.POLYFORK;

    @Column(name = "body_tone_code", nullable = false, length = 8)
    private String bodyToneCode = "p0";

    @Column(name = "headgear_code", nullable = false, length = 8)
    private String headgearCode = "h1";

    @Column(name = "outfit_code", nullable = false, length = 8)
    private String outfitCode = "o0";

    @Column(name = "accessory_code", nullable = false, length = 8)
    private String accessoryCode = "a0";

    @Column(name = "aura_code", nullable = false, length = 8)
    private String auraCode = "u0";

    @Column(name = "frame_code", nullable = false, length = 8, columnDefinition = "varchar(8) not null default 'f0'")
    private String frameCode = "f0";

    @Column(name = "stage_scene_key", nullable = false, length = 60)
    private String stageSceneKey = "/room-assets/midnight.png";

    @UpdateTimestamp
    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;
}
