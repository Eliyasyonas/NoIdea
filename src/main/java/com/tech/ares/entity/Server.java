package com.tech.ares.entity;

import com.tech.ares.enums.ServerStatus;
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
@Table(name = "servers")
public class Server {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    @Column(name = "server_id", nullable = false, updatable = false)
    private UUID serverId;

    @Column(nullable = false)
    private String name;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private ServerStatus status;

    @Column(nullable = false, unique = true)
    private String activationId;

    @Column(unique = true, length = 64)
    private String managedNodeId;

    @Column(nullable = false, unique = true, length = 64)
    private String accessTokenHash;

    protected Server() {
    }

    public Server(String name, String activationId, String accessTokenHash) {
        this.name = name;
        this.activationId = activationId;
        this.accessTokenHash = accessTokenHash;
        this.status = ServerStatus.PENDING;
    }

    public UUID getServerId() {
        return serverId;
    }

    public String getName() {
        return name;
    }

    public ServerStatus getStatus() {
        return status;
    }

    public String getActivationId() {
        return activationId;
    }

    public String getManagedNodeId() {
        return managedNodeId;
    }

    public String getAccessTokenHash() {
        return accessTokenHash;
    }

    public void markOnline(String managedNodeId) {
        if (managedNodeId == null || managedNodeId.isBlank()) {
            throw new IllegalArgumentException("Managed node ID must not be blank");
        }
        this.managedNodeId = managedNodeId;
        this.status = ServerStatus.ONLINE;
    }

    public void markOffline() {
        this.status = ServerStatus.OFFLINE;
    }
}