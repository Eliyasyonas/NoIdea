package com.tech.ares.ai.gemini;

import com.tech.ares.ai.request.AiMessage;
import com.tech.ares.ai.request.AiMessageRole;
import com.tech.ares.ai.request.AiRequest;
import com.tech.ares.ai.request.AiRequestType;
import com.tech.ares.exception.ApiException;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.web.client.RestClient;

import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.content;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.header;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.method;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withBadRequest;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;
import static org.springframework.http.HttpMethod.POST;

class GeminiAiServiceTest {

    private static final String MODEL = "gemini-3.8-flash";
    private static final String API_URL = "https://generativelanguage.googleapis.com/v1beta/models/"
            + MODEL + ":generateContent";

    @Test
    void sendsGeminiRequestUsingHeaderAndMapsTextResponse() {
        RestClient.Builder builder = RestClient.builder()
                .baseUrl("https://generativelanguage.googleapis.com");
        MockRestServiceServer server = MockRestServiceServer.bindTo(builder).build();
        server.expect(requestTo(API_URL))
                .andExpect(method(POST))
                .andExpect(header("x-goog-api-key", "test-key"))
                .andExpect(content().string(org.hamcrest.Matchers.containsString("Review these findings")))
                .andExpect(content().string(org.hamcrest.Matchers.containsString("Ares is a server-security monitoring")))
                .andExpect(content().string(org.hamcrest.Matchers.containsString("test server context")))
                .andExpect(content().string(org.hamcrest.Matchers.containsString("\"maxOutputTokens\":2048")))
                .andRespond(withSuccess("""
                        {"candidates":[{"content":{"parts":[{"text":"Reviewed "},{"text":"successfully."}]}}]}
                        """, MediaType.APPLICATION_JSON));
        GeminiAiService service = new GeminiAiService(builder.build(), "test-key", MODEL);
        AiRequest request = new AiRequest(AiRequestType.REVIEW,
                List.of(new AiMessage(AiMessageRole.USER, "Review these findings")));

        assertEquals("Reviewed successfully.", service.send(request,
                "Ares is a server-security monitoring application; test server context").content());
        server.verify();
    }

    @Test
    void reportsMissingApiKeyAsServiceUnavailable() {
        GeminiAiService service = new GeminiAiService(RestClient.builder().build(), "", MODEL);
        AiRequest request = new AiRequest(AiRequestType.CHAT,
                List.of(new AiMessage(AiMessageRole.USER, "Hello")));

        ApiException exception = assertThrows(ApiException.class, () -> service.send(request, "context"));

        assertEquals(503, exception.status().value());
        assertEquals("AI_NOT_CONFIGURED", exception.code());
    }

    @Test
    void mapsGeminiHttpFailureToGatewayErrorWithoutExposingProviderBody() {
        RestClient.Builder builder = RestClient.builder()
                .baseUrl("https://generativelanguage.googleapis.com");
        MockRestServiceServer server = MockRestServiceServer.bindTo(builder).build();
        server.expect(requestTo(API_URL))
                .andRespond(withBadRequest().body("provider error with confidential details"));
        GeminiAiService service = new GeminiAiService(builder.build(), "test-key", MODEL);
        AiRequest request = new AiRequest(AiRequestType.CHAT,
                List.of(new AiMessage(AiMessageRole.USER, "Hello")));

        ApiException exception = assertThrows(ApiException.class, () -> service.send(request, "context"));

        assertEquals(502, exception.status().value());
        assertEquals("AI_PROVIDER_ERROR", exception.code());
        org.junit.jupiter.api.Assertions.assertFalse(exception.getMessage().contains("confidential"));
        server.verify();
    }

    @Test
    void rejectsRequestWithoutUserMessage() {
        assertThrows(IllegalArgumentException.class, () -> new AiRequest(AiRequestType.CHAT,
                List.of(new AiMessage(AiMessageRole.SYSTEM, "system"))));
    }
}