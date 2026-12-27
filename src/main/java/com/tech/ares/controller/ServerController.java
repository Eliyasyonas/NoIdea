package com.tech.ares.controller;

import com.tech.ares.dto.request.RegisterServerRequest;
import com.tech.ares.dto.response.ServerRegistrationResponse;
import com.tech.ares.dto.response.ServerResponse;
import com.tech.ares.security.ServerAccessPrincipal;
import com.tech.ares.security.ServerAccessTokenService;
import com.tech.ares.service.ServerRegistrationService;
import jakarta.validation.Valid;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@RestController
@RequestMapping("/api/v1/servers")
public class ServerController {

    private final ServerRegistrationService serverRegistrationService;
    private final ServerAccessTokenService tokenService;

    public ServerController(ServerRegistrationService serverRegistrationService,
                            ServerAccessTokenService tokenService) {
        this.serverRegistrationService = serverRegistrationService;
        this.tokenService = tokenService;
    }

    @PostMapping
    public ResponseEntity<ServerRegistrationResponse> register(
            @Valid @RequestBody RegisterServerRequest request
    ) {
        ServerRegistrationService.Registration registration = serverRegistrationService.register(request.name());
        return ResponseEntity.status(HttpStatus.CREATED)
                .header(HttpHeaders.SET_COOKIE, tokenService.createCookie(
                        registration.serverId(), registration.cookieToken()).toString())
                .body(new ServerRegistrationResponse(registration.serverId(), registration.command(),
                        registration.expiresAt()));
    }

    @GetMapping
    public List<ServerResponse> list(Authentication authentication) {
        ServerAccessPrincipal principal = (ServerAccessPrincipal) authentication.getPrincipal();
        return serverRegistrationService.findAllAccessible(principal.serverIds()).stream()
                .map(server -> new ServerResponse(server.getServerId(), server.getName(), server.getStatus().toValue()))
                .toList();
    }
}