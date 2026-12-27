package com.tech.ares.security;

import org.junit.jupiter.api.Test;

import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

class ServerAccessTokenServiceTest {

    private final ServerAccessTokenService tokenService = new ServerAccessTokenService();

    @Test
    void generatesUniqueTokensAndValidatesOnlyTheirHash() {
        String token = tokenService.generateToken();
        String anotherToken = tokenService.generateToken();
        String tokenHash = tokenService.hashToken(token);

        assertNotEquals(token, tokenHash);
        assertNotEquals(token, anotherToken);
        assertTrue(tokenService.matches(token, tokenHash));
        assertFalse(tokenService.matches(anotherToken, tokenHash));
    }

    @Test
    void createsHttpOnlySecureStrictCookieScopedToApi() {
        String cookie = tokenService.createCookie(UUID.randomUUID(), tokenService.generateToken()).toString();

        assertTrue(cookie.contains("HttpOnly"));
        assertTrue(cookie.contains("Secure"));
        assertTrue(cookie.contains("SameSite=Strict"));
        assertTrue(cookie.contains("Path=/api"));
    }
}