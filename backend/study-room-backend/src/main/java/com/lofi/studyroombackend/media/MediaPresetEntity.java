package com.lofi.studyroombackend.media;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import org.hibernate.annotations.CreationTimestamp;
import org.hibernate.annotations.UpdateTimestamp;

import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "media_presets")
@Getter
@Setter
@NoArgsConstructor
public class MediaPresetEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @Column(name = "external_key", nullable = false, unique = true, length = 120)
    private String externalKey;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private MediaProvider provider;

    @Enumerated(EnumType.STRING)
    @Column(name = "media_type", nullable = false, length = 20)
    private MediaType mediaType;

    @Column(name = "external_id", nullable = false, length = 120)
    private String externalId;

    @Column(name = "canonical_url", nullable = false, length = 500)
    private String canonicalUrl;

    @Column(name = "embed_url", nullable = false, length = 500)
    private String embedUrl;

    @Column(nullable = false, length = 200)
    private String title;

    @Column(name = "author_name", length = 120)
    private String authorName;

    @Column(name = "thumbnail_url", length = 500)
    private String thumbnailUrl;

    @Column(length = 40)
    private String category;

    @Column(name = "is_active", nullable = false, columnDefinition = "boolean not null default true")
    private boolean active = true;

    @Column(name = "sort_order", nullable = false, columnDefinition = "integer not null default 0")
    private int sortOrder = 0;

    @CreationTimestamp
    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @UpdateTimestamp
    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;
}
