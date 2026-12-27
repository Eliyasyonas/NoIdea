package com.tech.ares.security;

import java.util.Set;
import java.util.UUID;

public record ServerAccessPrincipal(Set<UUID> serverIds) {

    public ServerAccessPrincipal {
        serverIds = Set.copyOf(serverIds);
    }
}