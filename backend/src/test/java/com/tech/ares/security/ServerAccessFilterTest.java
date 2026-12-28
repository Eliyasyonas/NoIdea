package com.tech.ares.security;

import com.tech.ares.entity.Scan;
import com.tech.ares.entity.Server;
import com.tech.ares.entity.Finding;
import com.tech.ares.entity.Fix;
import com.tech.ares.enums.Severity;
import com.tech.ares.repository.FindingRepository;
import com.tech.ares.repository.FixRepository;
import com.tech.ares.repository.ScanRepository;
import com.tech.ares.repository.ServerRepository;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockFilterChain;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.test.util.ReflectionTestUtils;

import jakarta.servlet.http.Cookie;
import java.util.Optional;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertInstanceOf;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

class ServerAccessFilterTest {

    private ServerRepository serverRepository;
    private ScanRepository scanRepository;
    private FindingRepository findingRepository;
    private FixRepository fixRepository;
    private ServerAccessTokenService tokenService;
    private ServerAccessFilter filter;

    @BeforeEach
    void setUp() {
        serverRepository = mock(ServerRepository.class);
        scanRepository = mock(ScanRepository.class);
        findingRepository = mock(FindingRepository.class);
        fixRepository = mock(FixRepository.class);
        tokenService = new ServerAccessTokenService();
        filter = new ServerAccessFilter(serverRepository, scanRepository, findingRepository, fixRepository, tokenService);
    }

    @AfterEach
    void clearSecurityContext() {
        SecurityContextHolder.clearContext();
    }

    @Test
    void authorizesServerRouteWithItsMatchingCookie() throws Exception {
        UUID serverId = UUID.randomUUID();
        String token = tokenService.generateToken();
        when(serverRepository.findById(serverId)).thenReturn(Optional.of(server(serverId, token)));

        MockHttpServletRequest request = new MockHttpServletRequest("POST",
                "/api/v1/servers/" + serverId + "/scans");
        request.setCookies(new Cookie(tokenService.cookieName(serverId), token));
        MockHttpServletResponse response = new MockHttpServletResponse();
        MockFilterChain chain = new MockFilterChain();

        filter.doFilter(request, response, chain);

        assertEquals(200, response.getStatus());
        assertInstanceOf(ServerAccessPrincipal.class,
                SecurityContextHolder.getContext().getAuthentication().getPrincipal());
        assertTrue(SecurityContextHolder.getContext().getAuthentication().isAuthenticated());
    }

    @Test
    void rejectsCookieThatBelongsToAnotherServer() throws Exception {
        UUID serverId = UUID.randomUUID();
        UUID otherServerId = UUID.randomUUID();
        String token = tokenService.generateToken();
        when(serverRepository.findById(serverId)).thenReturn(Optional.of(server(serverId, token)));

        MockHttpServletRequest request = new MockHttpServletRequest("GET", "/api/v1/servers/" + serverId);
        request.setCookies(new Cookie(tokenService.cookieName(otherServerId), token));
        MockHttpServletResponse response = new MockHttpServletResponse();
        MockFilterChain chain = new MockFilterChain();

        filter.doFilter(request, response, chain);

        assertEquals(404, response.getStatus());
        assertTrue(response.getContentType().startsWith("application/json"));
        assertEquals("{\"code\":\"NOT_FOUND\",\"message\":\"Resource not found\"}",
                response.getContentAsString());
        assertNull(chain.getRequest());
    }

    @Test
    void authorizesScanProgressOnlyWithCookieForItsOwningServer() throws Exception {
        UUID serverId = UUID.randomUUID();
        UUID scanId = UUID.randomUUID();
        String token = tokenService.generateToken();
        Scan scan = new Scan(serverId);
        when(scanRepository.findById(scanId)).thenReturn(Optional.of(scan));
        when(serverRepository.findById(serverId)).thenReturn(Optional.of(server(serverId, token)));

        MockHttpServletRequest request = new MockHttpServletRequest("GET", "/api/v1/scans/" + scanId);
        request.setCookies(new Cookie(tokenService.cookieName(serverId), token));
        MockHttpServletResponse response = new MockHttpServletResponse();
        MockFilterChain chain = new MockFilterChain();

        filter.doFilter(request, response, chain);

        assertEquals(200, response.getStatus());
        assertTrue(SecurityContextHolder.getContext().getAuthentication().isAuthenticated());
    }

    @Test
    void authorizesFindingAndFixRoutesAgainstTheirOwningServers() throws Exception {
        UUID serverId = UUID.randomUUID();
        UUID findingId = UUID.randomUUID();
        UUID fixId = UUID.randomUUID();
        String token = tokenService.generateToken();
        when(findingRepository.findById(findingId)).thenReturn(Optional.of(new Finding(
                serverId, UUID.randomUUID(), UUID.randomUUID(), "ssh", 22, "tcp", "0.0.0.0", false,
                Severity.INFO, "Listening on 0.0.0.0:22/tcp", java.util.List.of("network.block-port"))));
        when(fixRepository.findById(fixId)).thenReturn(Optional.of(new Fix(serverId, UUID.randomUUID(),
                "network.block-port")));
        when(serverRepository.findById(serverId)).thenReturn(Optional.of(server(serverId, token)));

        MockHttpServletResponse findingResponse = authorize(
                "POST", "/api/v1/findings/" + findingId + "/fixes", serverId, token);
        SecurityContextHolder.clearContext();
        MockHttpServletResponse findingLookupResponse = authorize(
                "GET", "/api/v1/findings/" + findingId, serverId, token);
        SecurityContextHolder.clearContext();
        MockHttpServletResponse fixResponse = authorize(
                "GET", "/api/v1/fixes/" + fixId, serverId, token);

        assertEquals(200, findingResponse.getStatus());
        assertEquals(200, findingLookupResponse.getStatus());
        assertEquals(200, fixResponse.getStatus());
    }

    private MockHttpServletResponse authorize(String method, String path, UUID serverId, String token)
            throws Exception {
        MockHttpServletRequest request = new MockHttpServletRequest(method, path);
        request.setCookies(new Cookie(tokenService.cookieName(serverId), token));
        MockHttpServletResponse response = new MockHttpServletResponse();
        filter.doFilter(request, response, new MockFilterChain());
        return response;
    }

    private Server server(UUID serverId, String token) {
        Server server = new Server("test", "activation", tokenService.hashToken(token));
        ReflectionTestUtils.setField(server, "serverId", serverId);
        return server;
    }
}