package com.tech.ares.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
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

    protected Fix() {
    }

    public Fix(UUID serverId) {
        this.serverId = serverId;
    }

    public UUID getFixId() {
        return fixId;
    }

    public UUID getServerId() {
        return serverId;
    }
}