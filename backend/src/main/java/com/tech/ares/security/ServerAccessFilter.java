package com.tech.ares.security;

import com.tech.ares.entity.Server;
import com.tech.ares.repository.FindingRepository;
import com.tech.ares.repository.FixRepository;
import com.tech.ares.repository.ScanRepository;
import com.tech.ares.repository.ServerRepository;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.Cookie;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;

public class ServerAccessFilter extends OncePerRequestFilter {

    private static final String API_PREFIX = "/api/v1";

    private final ServerRepository serverRepository;
    private final ScanRepository scanRepository;
    private final FindingRepository findingRepository;
    private final FixRepository fixRepository;
    private final ServerAccessTokenService tokenService;

    public ServerAccessFilter(ServerRepository serverRepository,
                              ScanRepository scanRepository,
                              FindingRepository findingRepository,
                              FixRepository fixRepository,
                              ServerAccessTokenService tokenService) {
        this.serverRepository = serverRepository;
        this.scanRepository = scanRepository;
        this.findingRepository = findingRepository;
        this.fixRepository = fixRepository;
        this.tokenService = tokenService;
    }

    @Override
    protected boolean shouldNotFilter(HttpServletRequest request) {
        return "POST".equalsIgnoreCase(request.getMethod())
                && "/api/v1/servers".equals(requestPath(request));
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request,
                                    HttpServletResponse response,
                                    FilterChain filterChain) throws ServletException, IOException {
        Set<UUID> authorizedServerIds = authorizedServerIds(request);
        if (authorizedServerIds.isEmpty()) {
            response.setStatus(HttpStatus.NOT_FOUND.value());
            response.setContentType(MediaType.APPLICATION_JSON_VALUE);
            response.setCharacterEncoding(StandardCharsets.UTF_8.name());
            response.getWriter().write("{\"code\":\"NOT_FOUND\",\"message\":\"Resource not found\"}");
            return;
        }

        var authentication = UsernamePasswordAuthenticationToken.authenticated(
                new ServerAccessPrincipal(authorizedServerIds), null,
                List.of(new SimpleGrantedAuthority("ROLE_SERVER_OWNER")));
        SecurityContextHolder.getContext().setAuthentication(authentication);
        filterChain.doFilter(request, response);
    }

    private Set<UUID> authorizedServerIds(HttpServletRequest request) {
        String path = requestPath(request);
        if (!path.startsWith(API_PREFIX + "/")) {
            return Set.of();
        }

        String[] segments = path.substring(API_PREFIX.length()).split("/");
        if ("GET".equalsIgnoreCase(request.getMethod())
                && segments.length == 2 && "servers".equals(segments[1])) {
            return authorizedServerIdsFromCookies(request.getCookies());
        }

        Optional<UUID> ownerId = resolveOwnerServerId(segments);
        if (ownerId.isEmpty()) {
            return Set.of();
        }

        UUID serverId = ownerId.orElseThrow();
        return serverRepository.findById(serverId)
                .filter(server -> hasValidCookie(request.getCookies(), server))
                .map(server -> Set.of(serverId))
                .orElseGet(Set::of);
    }

    private Optional<UUID> resolveOwnerServerId(String[] segments) {
        try {
            if (segments.length == 3 && "servers".equals(segments[1])) {
                return Optional.of(UUID.fromString(segments[2]));
            }
            if (segments.length == 4 && "servers".equals(segments[1]) && "scans".equals(segments[3])) {
                return Optional.of(UUID.fromString(segments[2]));
            }
            if (segments.length == 4 && "servers".equals(segments[1]) && "ai".equals(segments[3])) {
                return Optional.of(UUID.fromString(segments[2]));
            }
            if (segments.length == 3 && "scans".equals(segments[1])) {
                return scanRepository.findById(UUID.fromString(segments[2])).map(scan -> scan.getServerId());
            }
            if (segments.length == 3 && "findings".equals(segments[1])) {
                return findingRepository.findById(UUID.fromString(segments[2]))
                        .map(finding -> finding.getServerId());
            }
            if (segments.length == 4 && "findings".equals(segments[1]) && "fixes".equals(segments[3])) {
                return findingRepository.findById(UUID.fromString(segments[2])).map(finding -> finding.getServerId());
            }
            if (segments.length == 3 && "fixes".equals(segments[1])) {
                return fixRepository.findById(UUID.fromString(segments[2])).map(fix -> fix.getServerId());
            }
        } catch (IllegalArgumentException ignored) {
            return Optional.empty();
        }
        return Optional.empty();
    }

    private Set<UUID> authorizedServerIdsFromCookies(Cookie[] cookies) {
        if (cookies == null || cookies.length == 0) {
            return Set.of();
        }

        Map<String, List<String>> valuesByName = new HashMap<>();
        for (Cookie cookie : cookies) {
            valuesByName.computeIfAbsent(cookie.getName(), ignored -> new ArrayList<>()).add(cookie.getValue());
        }

        Set<UUID> authorizedIds = new HashSet<>();
        valuesByName.forEach((name, values) -> parseCookieServerId(name).ifPresent(serverId -> {
            if (values.size() == 1) {
                serverRepository.findById(serverId)
                        .filter(server -> tokenService.matches(values.getFirst(), server.getAccessTokenHash()))
                        .ifPresent(server -> authorizedIds.add(serverId));
            }
        }));
        return Set.copyOf(authorizedIds);
    }

    private boolean hasValidCookie(Cookie[] cookies, Server server) {
        if (cookies == null) {
            return false;
        }

        String expectedName = tokenService.cookieName(server.getServerId());
        List<String> matchingValues = new ArrayList<>();
        for (Cookie cookie : cookies) {
            if (expectedName.equals(cookie.getName())) {
                matchingValues.add(cookie.getValue());
            }
        }
        return matchingValues.size() == 1
                && tokenService.matches(matchingValues.getFirst(), server.getAccessTokenHash());
    }

    private Optional<UUID> parseCookieServerId(String cookieName) {
        String prefix = "ARES_SERVER_";
        if (!cookieName.startsWith(prefix)) {
            return Optional.empty();
        }
        try {
            UUID serverId = UUID.fromString(cookieName.substring(prefix.length()));
            return tokenService.cookieName(serverId).equals(cookieName) ? Optional.of(serverId) : Optional.empty();
        } catch (IllegalArgumentException ignored) {
            return Optional.empty();
        }
    }

    private static String requestPath(HttpServletRequest request) {
        String contextPath = request.getContextPath();
        String requestUri = request.getRequestURI();
        return requestUri.substring(contextPath.length());
    }
}