package com.tech.ares.service;

import com.tech.ares.dto.response.FindingResponse;
import com.tech.ares.entity.Finding;
import com.tech.ares.exception.ApiException;
import com.tech.ares.repository.FindingRepository;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;

import java.util.UUID;

@Service
public class FindingService {

    private final FindingRepository findingRepository;

    public FindingService(FindingRepository findingRepository) {
        this.findingRepository = findingRepository;
    }

    public FindingResponse getFinding(UUID findingId) {
        Finding finding = findingRepository.findById(findingId)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "NOT_FOUND", "Finding not found"));
        return new FindingResponse(finding.getFindingId(), finding.getServiceName(), finding.getPort(),
                finding.getProtocol(), finding.getListenAddress(), finding.isBlocked(),
                finding.getSeverity().toValue(), finding.getEvidence(), finding.getAvailableFixTypes());
    }
}