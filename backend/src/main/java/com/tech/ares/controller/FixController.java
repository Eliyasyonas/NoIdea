package com.tech.ares.controller;

import com.tech.ares.dto.request.StartFixRequest;
import com.tech.ares.dto.response.FixAcceptedResponse;
import com.tech.ares.dto.response.FixResponse;
import com.tech.ares.service.FixService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.UUID;

@RestController
@RequestMapping("/api/v1")
public class FixController {

    private final FixService fixService;

    public FixController(FixService fixService) {
        this.fixService = fixService;
    }

    @PostMapping("/findings/{findingId}/fixes")
    public ResponseEntity<FixAcceptedResponse> startFix(
            @PathVariable UUID findingId,
            @Valid @RequestBody StartFixRequest request
    ) {
        UUID fixId = fixService.startFix(findingId, request.fixType());
        return ResponseEntity.status(HttpStatus.ACCEPTED).body(new FixAcceptedResponse(fixId));
    }

    @GetMapping("/fixes/{fixId}")
    public FixResponse getFix(@PathVariable UUID fixId) {
        return fixService.getFix(fixId);
    }
}