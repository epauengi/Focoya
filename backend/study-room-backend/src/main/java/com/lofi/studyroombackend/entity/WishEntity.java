package com.lofi.studyroombackend.entity;

import com.lofi.studyroombackend.entity.enums.WishCategory;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Index;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import org.hibernate.annotations.Check;
import org.hibernate.annotations.CreationTimestamp;
import org.hibernate.annotations.OnDelete;
import org.hibernate.annotations.OnDeleteAction;

import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "wishes", indexes = {
        @Index(name = "idx_wishes_created_at", columnList = "created_at"),
        @Index(name = "idx_wishes_user_id", columnList = "user_id")
})
@Check(name = "chk_wishes_blessing_count", constraints = "blessing_count >= 0")
@Getter
@Setter
@NoArgsConstructor
public class WishEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    // NULL với các thẻ điều ước mẫu do hệ thống seed để cây đa luôn sinh động.
    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "user_id")
    @OnDelete(action = OnDeleteAction.CASCADE)
    private UserEntity user;

    @Column(nullable = false, length = 140)
    private String content;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private WishCategory category = WishCategory.EXAM;

    @Column(name = "paper_color", nullable = false, length = 20, columnDefinition = "varchar(20) not null default 'cream'")
    private String paperColor = "cream";

    @Column(name = "ink_color", nullable = false, length = 20, columnDefinition = "varchar(20) not null default 'ink'")
    private String inkColor = "ink";

    @Column(name = "is_anonymous", nullable = false, columnDefinition = "boolean not null default false")
    private boolean isAnonymous = false;

    @Column(name = "is_fulfilled", nullable = false, columnDefinition = "boolean not null default false")
    private boolean isFulfilled = false;

    @Column(name = "fulfilled_at")
    private Instant fulfilledAt;

    @Column(name = "blessing_count", nullable = false, columnDefinition = "integer not null default 0")
    private int blessingCount = 0;

    @Column(name = "is_rejected", nullable = false, columnDefinition = "boolean not null default false")
    private boolean isRejected = false;

    @Column(name = "rejection_reason", length = 160)
    private String rejectionReason;

    @CreationTimestamp
    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;
}
