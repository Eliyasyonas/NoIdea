package com.tech.ares.controller;

import com.tech.ares.dto.request.StartScanRequest;
import com.tech.ares.dto.response.ScanAcceptedResponse;
import com.tech.ares.dto.response.ScanResponse;
import com.tech.ares.service.ScanService;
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
public class ScanController {

    private final ScanService scanService;

    public ScanController(ScanService scanService) {
        this.scanService = scanService;
    }

    @PostMapping("/servers/{serverId}/scans")
    public ResponseEntity<ScanAcceptedResponse> startScan(
            @PathVariable UUID serverId,
            @Valid @RequestBody StartScanRequest request
    ) {
        UUID scanId = scanService.startScan(serverId, request.checkTypes());
        return ResponseEntity.status(HttpStatus.ACCEPTED).body(new ScanAcceptedResponse(scanId));
    }

    @GetMapping("/scans/{scanId}")
    public ScanResponse getScan(@PathVariable UUID scanId) {
        return scanService.getScan(scanId);
    }
}