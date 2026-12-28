package com.tech.ares.check;

import com.tech.ares.entity.Server;
import com.tech.ares.enums.Severity;
import com.tech.ares.service.SsmService;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.json.JsonMapper;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class ImportantServicesCheckTest {

    private final SsmService ssmService = mock(SsmService.class);
    private final ImportantServicesCheck check = new ImportantServicesCheck(ssmService);
    private final JsonMapper jsonMapper = JsonMapper.builder().build();

    @Test
    void mapsValidSsmServicesAndOffersOnlySafeFixes() throws Exception {
        Server server = onlineServer();
        when(ssmService.sendImportantServicesCheck("managed-node")).thenReturn("command-id");
        when(ssmService.waitForCommand("command-id", "managed-node")).thenReturn(result("""
                [
                  {"serviceName":"ssh","port":22,"protocol":"tcp","listenAddress":"0.0.0.0","blocked":false},
                  {"serviceName":"https","port":443,"protocol":"tcp","listenAddress":"0.0.0.0","blocked":false}
                ]
                """));

        var findings = check.execute(server);

        assertEquals("network.important-services", check.checkType());
        assertEquals(2, findings.size());
        assertEquals("ssh", findings.getFirst().serviceName());
        assertEquals(22, findings.getFirst().port());
        assertEquals(Severity.INFO, findings.getFirst().severity());
        assertTrue(findings.getFirst().availableFixTypes().contains("network.block-port"));
        assertTrue(findings.get(1).availableFixTypes().isEmpty());
        verify(ssmService).sendImportantServicesCheck("managed-node");
        verify(ssmService).waitForCommand("command-id", "managed-node");
    }

    @Test
    void rejectsMalformedFindingData() throws Exception {
        when(ssmService.sendImportantServicesCheck("managed-node")).thenReturn("command-id");
        when(ssmService.waitForCommand("command-id", "managed-node")).thenReturn(result("""
                [{"serviceName":"ssh","port":70000,"protocol":"tcp","listenAddress":"0.0.0.0","blocked":false}]
                """));

        assertThrows(IllegalStateException.class, () -> check.execute(onlineServer()));
    }

    @Test
    void treatsFailedSsmCommandsAsFailedChecks() throws Exception {
        when(ssmService.sendImportantServicesCheck("managed-node")).thenReturn("command-id");
        when(ssmService.waitForCommand("command-id", "managed-node"))
                .thenReturn(new SsmService.CommandResult("Failed", null, 1, "", "", null, "document failed", false));

        IllegalStateException exception = assertThrows(IllegalStateException.class,
                () -> check.execute(onlineServer()));

        assertEquals("document failed", exception.getMessage());
    }

    @Test
    void rejectsOutputForAnotherCheckType() throws Exception {
        when(ssmService.sendImportantServicesCheck("managed-node")).thenReturn("command-id");
        when(ssmService.waitForCommand("command-id", "managed-node"))
                .thenReturn(new SsmService.CommandResult("Success", "network.other-check", 0,
                        "", "", jsonMapper.readTree("[]"), null, true));

        assertThrows(IllegalStateException.class, () -> check.execute(onlineServer()));
    }

    private Server onlineServer() {
        Server server = new Server("test", "activation", "token-hash");
        server.markOnline("managed-node");
        return server;
    }

    private SsmService.CommandResult result(String data) throws Exception {
        return new SsmService.CommandResult("Success", "network.important-services", 0, "", "",
                jsonMapper.readTree(data), null, true);
    }
}