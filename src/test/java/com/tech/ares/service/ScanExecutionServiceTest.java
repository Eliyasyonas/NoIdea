package com.tech.ares.service;

import com.tech.ares.check.Check;
import com.tech.ares.entity.CheckResult;
import com.tech.ares.entity.Scan;
import com.tech.ares.entity.Server;
import com.tech.ares.enums.CheckStatus;
import com.tech.ares.enums.ScanStatus;
import com.tech.ares.enums.Severity;
import com.tech.ares.repository.CheckResultRepository;
import com.tech.ares.repository.FindingRepository;
import com.tech.ares.repository.ScanRepository;
import com.tech.ares.repository.ServerRepository;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.mockito.ArgumentMatchers.anyList;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class ScanExecutionServiceTest {

    @Test
    void marksScanPartialWhenSomeChecksFail() throws Exception {
        ScanRepository scanRepository = mock(ScanRepository.class);
        ServerRepository serverRepository = mock(ServerRepository.class);
        CheckResultRepository checkResultRepository = mock(CheckResultRepository.class);
        FindingRepository findingRepository = mock(FindingRepository.class);
        Check successfulCheck = mock(Check.class);
        Check failingCheck = mock(Check.class);

        UUID scanId = UUID.randomUUID();
        UUID serverId = UUID.randomUUID();
        Scan scan = new Scan(serverId);
        ReflectionTestUtils.setField(scan, "scanId", scanId);
        CheckResult successfulResult = result(scanId, "network.success");
        CheckResult failedResult = result(scanId, "network.failure");
        Server server = new Server("test", "activation", "token-hash");
        server.markOnline("managed-node");

        when(successfulCheck.checkType()).thenReturn("network.success");
        when(failingCheck.checkType()).thenReturn("network.failure");
        when(successfulCheck.execute(server)).thenReturn(List.of(new Check.FindingData(
                "ssh", 22, "tcp", "0.0.0.0", false, Severity.INFO,
                "Listening on 0.0.0.0:22/tcp", List.of("network.block-port"))));
        when(failingCheck.execute(server)).thenThrow(new IllegalStateException("SSM check failed"));
        when(scanRepository.findById(scanId)).thenReturn(Optional.of(scan));
        when(checkResultRepository.findAllByScanIdOrderByCheckTypeAsc(scanId))
                .thenReturn(List.of(successfulResult, failedResult));
        when(serverRepository.findById(serverId)).thenReturn(Optional.of(server));

        ScanExecutionService service = new ScanExecutionService(scanRepository, serverRepository,
                checkResultRepository, findingRepository, List.of(successfulCheck, failingCheck));
        service.executeScan(scanId);

        assertEquals(ScanStatus.PARTIAL, scan.getStatus());
        assertNotNull(scan.getStartedAt());
        assertNotNull(scan.getFinishedAt());
        assertEquals(CheckStatus.COMPLETED, successfulResult.getStatus());
        assertEquals(CheckStatus.FAILED, failedResult.getStatus());
        assertEquals("SSM check failed", failedResult.getErrorMessage());
        verify(findingRepository).saveAll(anyList());
    }

    private CheckResult result(UUID scanId, String checkType) {
        CheckResult result = new CheckResult(scanId, checkType);
        ReflectionTestUtils.setField(result, "checkResultId", UUID.randomUUID());
        return result;
    }
}