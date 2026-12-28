package com.tech.ares.entity;

import com.tech.ares.enums.FixStatus;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

import java.util.UUID;

@Entity
@Table(name = "fixes")
public class Fix {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    @Column(name = "fix_id", nullable = false, updatable = false)
    private UUID fixId;

    @Column(name = "server_id", nullable = false)
    private UUID serverId;

    @Column(name = "finding_id", nullable = false, updatable = false)
    private UUID findingId;

    @Column(name = "fix_type", nullable = false, updatable = false)
    private String fixType;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private FixStatus status;

    @Column(name = "error_message", length = 2000)
    private String errorMessage;

    protected Fix() {
    }

    public Fix(UUID serverId, UUID findingId, String fixType) {
        this.serverId = serverId;
        this.findingId = findingId;
        this.fixType = fixType;
        this.status = FixStatus.QUEUED;
    }

    public UUID getFixId() {
        return fixId;
    }

    public UUID getServerId() {
        return serverId;
    }

    public UUID getFindingId() {
        return findingId;
    }

    public String getFixType() {
        return fixType;
    }

    public FixStatus getStatus() {
        return status;
    }

    public String getErrorMessage() {
        return errorMessage;
    }

    public void markRunning() {
        this.status = FixStatus.RUNNING;
        this.errorMessage = null;
    }

    public void finish(FixStatus status, String errorMessage) {
        if (status != FixStatus.COMPLETED && status != FixStatus.FAILED) {
            throw new IllegalArgumentException("A fix can only finish in a terminal status");
        }
        this.status = status;
        this.errorMessage = errorMessage == null || errorMessage.length() <= 2_000
                ? errorMessage
                : errorMessage.substring(0, 2_000);
    }
}