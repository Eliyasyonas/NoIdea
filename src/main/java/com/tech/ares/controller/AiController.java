package com.tech.ares.controller;

import com.tech.ares.ai.AiResponse;
import com.tech.ares.ai.AiService;
import com.tech.ares.ai.context.AiContextService;
import com.tech.ares.ai.request.AiRequest;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.UUID;

@RestController
@RequestMapping("/api/v1/servers/{serverId}/ai")
public class AiController {

    private final AiService aiService;
    private final AiContextService aiContextService;

    public AiController(AiService aiService, AiContextService aiContextService) {
        this.aiService = aiService;
        this.aiContextService = aiContextService;
    }

    @PostMapping
    public AiResponse send(@PathVariable UUID serverId, @RequestBody AiRequest request) {
        return aiService.send(request, aiContextService.contextForServer(serverId));
    }
}