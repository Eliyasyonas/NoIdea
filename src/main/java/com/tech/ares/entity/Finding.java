package com.tech.ares.entity;

import com.tech.ares.enums.Severity;
import jakarta.persistence.Column;
import jakarta.persistence.CollectionTable;
import jakarta.persistence.ElementCollection;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.Table;

import java.util.List;
import java.util.UUID;

@Entity
@Table(name = "findings")
public class Finding {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    @Column(name = "finding_id", nullable = false, updatable = false)
    private UUID findingId;

    @Column(name = "server_id", nullable = false)
    private UUID serverId;

    @Column(name = "scan_id", nullable = false)
    private UUID scanId;

    @Column(name = "check_result_id", nullable = false)
    private UUID checkResultId;

    @Column(name = "service_name", nullable = false)
    private String serviceName;

    @Column(nullable = false)
    private int port;

    @Column(nullable = false, length = 8)
    private String protocol;

    @Column(name = "listen_address", nullable = false)
    private String listenAddress;

    @Column(nullable = false)
    private boolean blocked;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private Severity severity;

    @Column(nullable = false, length = 1000)
    private String evidence;

    @ElementCollection(fetch = FetchType.EAGER)
    @CollectionTable(name = "finding_available_fix_types", joinColumns = @JoinColumn(name = "finding_id"))
    @Column(name = "fix_type", nullable = false)
    private List<String> availableFixTypes = List.of();

    protected Finding() {
    }

    public Finding(UUID serverId, UUID scanId, UUID checkResultId, String serviceName, int port,
                   String protocol, String listenAddress, boolean blocked, Severity severity,
                   String evidence, List<String> availableFixTypes) {
        this.serverId = serverId;
        this.scanId = scanId;
        this.checkResultId = checkResultId;
        this.serviceName = serviceName;
        this.port = port;
        this.protocol = protocol;
        this.listenAddress = listenAddress;
        this.blocked = blocked;
        this.severity = severity;
        this.evidence = evidence;
        this.availableFixTypes = List.copyOf(availableFixTypes);
    }

    public UUID getFindingId() {
        return findingId;
    }

    public UUID getServerId() {
        return serverId;
    }

    public UUID getScanId() {
        return scanId;
    }

    public UUID getCheckResultId() {
        return checkResultId;
    }

    public String getServiceName() {
        return serviceName;
    }

    public int getPort() {
        return port;
    }

    public String getProtocol() {
        return protocol;
    }

    public String getListenAddress() {
        return listenAddress;
    }

    public boolean isBlocked() {
        return blocked;
    }

    public Severity getSeverity() {
        return severity;
    }

    public String getEvidence() {
        return evidence;
    }

    public List<String> getAvailableFixTypes() {
        return List.copyOf(availableFixTypes);
    }
}