package com.tech.ares.service;

import com.tech.ares.aws.exception.AwsSsmException;
import com.tech.ares.entity.Server;
import com.tech.ares.enums.ServerStatus;
import com.tech.ares.exception.ApiException;
import com.tech.ares.repository.ServerRepository;
import com.tech.ares.security.ServerAccessTokenService;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;

import java.time.Instant;
import java.util.Collection;
import java.util.List;
import java.util.UUID;

@Service
public class ServerRegistrationService {

    private final ServerRepository serverRepository;
    private final SsmService ssmService;
    private final ServerAccessTokenService tokenService;

    public ServerRegistrationService(ServerRepository serverRepository,
                                      SsmService ssmService,
                                      ServerAccessTokenService tokenService) {
        this.serverRepository = serverRepository;
        this.ssmService = ssmService;
        this.tokenService = tokenService;
    }

    public Registration register(String name) {
        if (name == null || name.isBlank()) {
            throw new IllegalArgumentException("Server name must not be blank");
        }

        SsmService.RegistrationActivation activation = ssmService.createActivation();
        String cookieToken = tokenService.generateToken();
        Server server = serverRepository.save(new Server(
                name.trim(), activation.activationId(), tokenService.hashToken(cookieToken)));

        return new Registration(server.getServerId(), server.getName(), server.getStatus(),
                activation.command(), activation.expiresAt(), cookieToken);
    }

    public List<Server> findAllAccessible(Collection<UUID> serverIds) {
        if (serverIds.isEmpty()) {
            return List.of();
        }
        return serverRepository.findAllByServerIdIn(serverIds).stream()
                .map(this::refreshServerStatus)
                .toList();
    }

    public Server refreshServerStatus(Server server) {
        SsmService.ManagedNode onlineNode;
        try {
            onlineNode = ssmService.findOnlineNodeForActivation(server.getActivationId()).orElse(null);
        } catch (AwsSsmException exception) {
            throw new ApiException(HttpStatus.CONFLICT, "SERVER_OFFLINE",
                    "AWS Systems Manager could not verify the server's availability");
        }

        if (onlineNode != null) {
            if (server.getStatus() != ServerStatus.ONLINE
                    || !onlineNode.instanceId().equals(server.getManagedNodeId())) {
                server.markOnline(onlineNode.instanceId());
                return serverRepository.save(server);
            }
        } else if (server.getStatus() == ServerStatus.ONLINE) {
            server.markOffline();
            return serverRepository.save(server);
        }
        return server;
    }

    public record Registration(
            UUID serverId,
            String name,
            ServerStatus status,
            String command,
            Instant expiresAt,
            String cookieToken
    ) {
    }
}