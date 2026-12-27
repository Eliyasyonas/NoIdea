package com.tech.ares.controller;

import com.tech.ares.dto.response.FindingResponse;
import com.tech.ares.service.FindingService;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.UUID;

@RestController
@RequestMapping("/api/v1/findings")
public class FindingController {

    private final FindingService findingService;

    public FindingController(FindingService findingService) {
        this.findingService = findingService;
    }

    @GetMapping("/{findingId}")
    public FindingResponse getFinding(@PathVariable UUID findingId) {
        return findingService.getFinding(findingId);
    }
}