package com.tech.ares.ai;

import com.tech.ares.ai.request.AiRequest;

public interface AiService {

    AiResponse send(AiRequest request, String backendContext);
}