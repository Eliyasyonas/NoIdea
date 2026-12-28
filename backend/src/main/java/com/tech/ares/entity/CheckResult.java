package com.tech.ares.entity;

import com.tech.ares.enums.CheckStatus;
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
@Table(name = "check_results")
public class CheckResult {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    @Column(name = "check_result_id", nullable = false, updatable = false)
    private UUID checkResultId;

    @Column(name = "scan_id", nullable = false)
    private UUID scanId;

    @Column(name = "check_type", nullable = false)
    private String checkType;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private CheckStatus status;

    @Column(name = "error_message", length = 2000)
    private String errorMessage;

    protected CheckResult() {
    }

    public CheckResult(UUID scanId, String checkType) {
        this.scanId = scanId;
        this.checkType = checkType;
        this.status = CheckStatus.QUEUED;
    }

    public UUID getCheckResultId() {
        return checkResultId;
    }

    public UUID getScanId() {
        return scanId;
    }

    public String getCheckType() {
        return checkType;
    }

    public CheckStatus getStatus() {
        return status;
    }

    public String getErrorMessage() {
        return errorMessage;
    }

    public void markRunning() {
        this.status = CheckStatus.RUNNING;
        this.errorMessage = null;
    }

    public void finish(CheckStatus status, String errorMessage) {
        if (status != CheckStatus.COMPLETED && status != CheckStatus.FAILED) {
            throw new IllegalArgumentException("A check can only finish in a terminal status");
        }
        this.status = status;
        this.errorMessage = errorMessage;
    }
}