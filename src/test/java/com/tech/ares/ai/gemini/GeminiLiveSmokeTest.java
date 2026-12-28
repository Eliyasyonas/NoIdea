package com.tech.ares.ai.gemini;

import com.tech.ares.ai.AiResponse;
import com.tech.ares.ai.AiService;
import com.tech.ares.ai.request.AiMessage;
import com.tech.ares.ai.request.AiMessageRole;
import com.tech.ares.ai.request.AiRequest;
import com.tech.ares.ai.request.AiRequestType;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfSystemProperty;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;

import java.util.List;

import static org.junit.jupiter.api.Assertions.assertFalse;

@SpringBootTest
@EnabledIfSystemProperty(named = "gemini.live", matches = "true")
class GeminiLiveSmokeTest {

    @Autowired
    private AiService aiService;

    @Test
    void sendsRealRequestToConfiguredGeminiModel() {
        AiRequest request = new AiRequest(AiRequestType.CHAT,
                List.of(new AiMessage(AiMessageRole.USER,
                        "Reply with exactly: Gemini API request succeeded.")));

        AiResponse response = aiService.send(request, "Connectivity smoke test.");

        assertFalse(response.content().isBlank());
    }
}