package com.tech.ares.service;

import tools.jackson.databind.JsonNode;

import java.time.Instant;
import java.util.Optional;

public interface SsmService {

    RegistrationActivation createActivation();

    Optional<ManagedNode> findOnlineNodeForActivation(String activationId);

    String sendImportantServicesCheck(String managedNodeId);

    String sendBlockPortFix(String managedNodeId, int port, String protocol);

    CommandResult waitForCommand(String commandId, String managedNodeId) throws InterruptedException;

    record RegistrationActivation(String activationId, String command, Instant expiresAt) {
    }

    record ManagedNode(String instanceId, String pingStatus) {
    }

    record CommandResult(
            String status,
            String type,
            Integer responseCode,
            String standardOutput,
            String standardError,
            JsonNode data,
            String error,
            boolean success
    ) {
    }
}