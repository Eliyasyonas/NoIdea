package com.tech.ares.entity;

import com.tech.ares.enums.ScanStatus;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "scans")
public class Scan {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    @Column(name = "scan_id", nullable = false, updatable = false)
    private UUID scanId;

    @Column(name = "server_id", nullable = false)
    private UUID serverId;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private ScanStatus status;

    @Column(name = "started_at")
    private Instant startedAt;

    @Column(name = "finished_at")
    private Instant finishedAt;

    protected Scan() {
    }

    public Scan(UUID serverId) {
        this.serverId = serverId;
        this.status = ScanStatus.QUEUED;
    }

    public UUID getScanId() {
        return scanId;
    }

    public UUID getServerId() {
        return serverId;
    }

    public ScanStatus getStatus() {
        return status;
    }

    public Instant getStartedAt() {
        return startedAt;
    }

    public Instant getFinishedAt() {
        return finishedAt;
    }

    public void markRunning() {
        this.status = ScanStatus.RUNNING;
        this.startedAt = Instant.now();
    }

    public void finish(ScanStatus status) {
        if (status != ScanStatus.COMPLETED && status != ScanStatus.PARTIAL && status != ScanStatus.FAILED) {
            throw new IllegalArgumentException("A scan can only finish in a terminal status");
        }
        this.status = status;
        this.finishedAt = Instant.now();
    }
}