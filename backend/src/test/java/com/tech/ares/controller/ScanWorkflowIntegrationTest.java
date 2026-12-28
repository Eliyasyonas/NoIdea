package com.tech.ares.controller;

import com.tech.ares.entity.Server;
import com.tech.ares.entity.Finding;
import com.tech.ares.enums.Severity;
import com.tech.ares.ai.AiResponse;
import com.tech.ares.ai.AiService;
import com.tech.ares.aws.exception.AwsSsmException;
import com.tech.ares.entity.CheckResult;
import com.tech.ares.entity.Scan;
import com.tech.ares.repository.FindingRepository;
import com.tech.ares.repository.CheckResultRepository;
import com.tech.ares.repository.ScanRepository;
import com.tech.ares.repository.ServerRepository;
import com.tech.ares.security.ServerAccessTokenService;
import com.tech.ares.service.SsmService;
import com.tech.ares.enums.CheckStatus;
import com.tech.ares.enums.ScanStatus;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import tools.jackson.databind.json.JsonMapper;
import software.amazon.awssdk.core.exception.SdkClientException;

import jakarta.servlet.http.Cookie;
import java.util.Optional;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.when;
import static org.mockito.Mockito.verify;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.options;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@TestPropertySource(properties = "ares.web.allowed-origins=https://frontend.example.test")
@AutoConfigureMockMvc
class ScanWorkflowIntegrationTest {

    private static final String CHECK_TYPE = "network.important-services";

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ServerRepository serverRepository;

    @Autowired
    private FindingRepository findingRepository;

    @Autowired
    private CheckResultRepository checkResultRepository;

    @Autowired
    private ScanRepository scanRepository;

    @Autowired
    private ServerAccessTokenService tokenService;

    @MockitoBean
    private SsmService ssmService;

    @MockitoBean
    private AiService aiService;

    private Server server;
    private String cookieToken;

    @BeforeEach
    void setUp() {
        findingRepository.deleteAll();
        checkResultRepository.deleteAll();
        scanRepository.deleteAll();
        serverRepository.deleteAll();
        cookieToken = tokenService.generateToken();
        server = new Server("scan-test", "activation-id", tokenService.hashToken(cookieToken));
        server.markOnline("mi-0123456789abcdef0");
        server = serverRepository.save(server);
    }

    @Test
    void getsFindingByIdWhenBrowserOwnsServer() throws Exception {
        Finding finding = findingRepository.save(new Finding(server.getServerId(), UUID.randomUUID(),
                UUID.randomUUID(), "ssh", 22, "tcp", "0.0.0.0", false, Severity.INFO,
                "Listening on 0.0.0.0:22/tcp", java.util.List.of("network.block-port")));

        mockMvc.perform(get("/api/v1/findings/{findingId}", finding.getFindingId()).cookie(serverCookie()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.findingId").value(finding.getFindingId().toString()))
                .andExpect(jsonPath("$.serviceName").value("ssh"))
                .andExpect(jsonPath("$.availableFixTypes[0]").value("network.block-port"));
    }

    @Test
    void hidesFindingFromInvalidServerCookie() throws Exception {
        Finding finding = findingRepository.save(new Finding(server.getServerId(), UUID.randomUUID(),
                UUID.randomUUID(), "ssh", 22, "tcp", "0.0.0.0", false, Severity.INFO,
                "Listening on 0.0.0.0:22/tcp", java.util.List.of("network.block-port")));
        Cookie invalidCookie = new Cookie(tokenService.cookieName(server.getServerId()), "invalid-token");

        mockMvc.perform(get("/api/v1/findings/{findingId}", finding.getFindingId()).cookie(invalidCookie))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("NOT_FOUND"));
    }

    @Test
    void sendsAiRequestForServerWithValidCookie() throws Exception {
        when(aiService.send(org.mockito.ArgumentMatchers.any(), anyString()))
                .thenReturn(new AiResponse("Review complete"));

        mockMvc.perform(post("/api/v1/servers/{serverId}/ai", server.getServerId())
                        .cookie(serverCookie())
                        .header("Origin", "https://frontend.example.test")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"type":"REVIEW","messages":[{"role":"USER","content":"Review these findings"}]}
                                """))
                .andExpect(status().isOk())
                .andExpect(header().string("Access-Control-Allow-Origin", "https://frontend.example.test"))
                .andExpect(header().string("Access-Control-Allow-Credentials", "true"))
                .andExpect(jsonPath("$.content").value("Review complete"));

        org.mockito.ArgumentCaptor<String> contextCaptor = org.mockito.ArgumentCaptor.forClass(String.class);
        verify(aiService).send(org.mockito.ArgumentMatchers.any(), contextCaptor.capture());
        assertTrue(contextCaptor.getValue().contains("Ares is a server-security monitoring and remediation application"));
        assertTrue(contextCaptor.getValue().contains("No finished scan results are available"));
    }

    @Test
    void addsLatestServerScanFindingsToAiBackendContext() throws Exception {
        Scan scan = new Scan(server.getServerId());
        scan.finish(ScanStatus.COMPLETED);
        scan = scanRepository.save(scan);
        CheckResult checkResult = new CheckResult(scan.getScanId(), CHECK_TYPE);
        checkResult.finish(CheckStatus.COMPLETED, null);
        checkResult = checkResultRepository.save(checkResult);
        findingRepository.save(new Finding(server.getServerId(), scan.getScanId(), checkResult.getCheckResultId(),
                "ssh", 22, "tcp", "0.0.0.0", false, Severity.HIGH,
                "Listening on all interfaces", java.util.List.of("network.block-port")));
        when(aiService.send(org.mockito.ArgumentMatchers.any(), anyString()))
                .thenReturn(new AiResponse("Scan reviewed"));

        mockMvc.perform(post("/api/v1/servers/{serverId}/ai", server.getServerId())
                        .cookie(serverCookie())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"type":"REVIEW","messages":[{"role":"USER","content":"Analyze my server"}]}
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content").value("Scan reviewed"));

        org.mockito.ArgumentCaptor<String> contextCaptor = org.mockito.ArgumentCaptor.forClass(String.class);
        verify(aiService).send(org.mockito.ArgumentMatchers.any(), contextCaptor.capture());
        assertTrue(contextCaptor.getValue().contains("Latest available scan: status=completed"));
        assertTrue(contextCaptor.getValue().contains("network.important-services: completed"));
        assertTrue(contextCaptor.getValue().contains("service=ssh"));
        assertTrue(contextCaptor.getValue().contains("0.0.0.0:22/tcp"));
        assertTrue(contextCaptor.getValue().contains("Listening on all interfaces"));
    }

    @Test
    void rejectsAiRequestWithoutOwningServerCookie() throws Exception {
        Cookie invalidCookie = new Cookie(tokenService.cookieName(server.getServerId()), "invalid-token");

        mockMvc.perform(post("/api/v1/servers/{serverId}/ai", server.getServerId())
                        .cookie(invalidCookie)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"type":"CHAT","messages":[{"role":"USER","content":"Hello"}]}
                                """))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("NOT_FOUND"));
    }

    @Test
    void allowsCredentialedCorsPreflightFromConfiguredFrontend() throws Exception {
        mockMvc.perform(options("/api/v1/servers/{serverId}/ai", server.getServerId())
                        .header("Origin", "https://frontend.example.test")
                        .header("Access-Control-Request-Method", "POST")
                        .header("Access-Control-Request-Headers", "content-type"))
                .andExpect(status().isOk())
                .andExpect(header().string("Access-Control-Allow-Origin", "https://frontend.example.test"))
                .andExpect(header().string("Access-Control-Allow-Credentials", "true"));
    }

    @Test
    void rejectsCorsPreflightFromUnconfiguredFrontend() throws Exception {
        mockMvc.perform(options("/api/v1/servers/{serverId}/ai", server.getServerId())
                        .header("Origin", "https://untrusted.example.test")
                        .header("Access-Control-Request-Method", "POST")
                        .header("Access-Control-Request-Headers", "content-type"))
                .andExpect(status().isForbidden())
                .andExpect(header().doesNotExist("Access-Control-Allow-Origin"));
    }

    @Test
    void startsScanAndReturnsPersistedFindingsInTheReport() throws Exception {
        when(ssmService.findOnlineNodeForActivation("activation-id"))
                .thenReturn(Optional.of(new SsmService.ManagedNode("mi-0123456789abcdef0", "Online")));
        when(ssmService.sendImportantServicesCheck("mi-0123456789abcdef0")).thenReturn("command-id");
        when(ssmService.waitForCommand("command-id", "mi-0123456789abcdef0"))
                .thenReturn(new SsmService.CommandResult("Success", CHECK_TYPE, 0, "", "",
                        JsonMapper.builder().build().readTree("""
                                [{"serviceName":"ssh","port":22,"protocol":"tcp","listenAddress":"0.0.0.0","blocked":false}]
                                """), null, true));

        String response = mockMvc.perform(post("/api/v1/servers/{serverId}/scans", server.getServerId())
                        .cookie(serverCookie())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"checkTypes":["network.important-services"]}
                                """))
                .andExpect(status().isAccepted())
                .andExpect(jsonPath("$.scanId").exists())
                .andReturn()
                .getResponse()
                .getContentAsString();
        UUID scanId = UUID.fromString(JsonMapper.builder().build().readTree(response).get("scanId").asString());

        String report = awaitReport(scanId);

        assertNotNull(report);
        JsonMapper mapper = JsonMapper.builder().build();
        var reportNode = mapper.readTree(report);
        assertEquals("completed", reportNode.get("status").asString());
        assertEquals("completed", reportNode.get("checkResults").get(0).get("status").asString());
        assertEquals("ssh", reportNode.get("checkResults").get(0).get("findings").get(0)
                .get("serviceName").asString());
        assertEquals(22, reportNode.get("checkResults").get(0).get("findings").get(0).get("port").asInt());
    }

    @Test
    void rejectsUnknownCheckTypesWithContractError() throws Exception {
        mockMvc.perform(post("/api/v1/servers/{serverId}/scans", server.getServerId())
                        .cookie(serverCookie())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"checkTypes":["unknown.check"]}
                                """))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("INVALID_REQUEST"));
    }

    @Test
    void refreshesPendingRegistrationWhenSsmReportsTheManagedNode() throws Exception {
        serverRepository.deleteAll();
        cookieToken = tokenService.generateToken();
        server = serverRepository.save(new Server("pending-test", "pending-activation",
                tokenService.hashToken(cookieToken)));
        when(ssmService.findOnlineNodeForActivation("pending-activation"))
                .thenReturn(Optional.of(new SsmService.ManagedNode("mi-0123456789abcdef0", "Online")));

        mockMvc.perform(get("/api/v1/servers").cookie(serverCookie()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].status").value("online"));

        Server updatedServer = serverRepository.findById(server.getServerId()).orElseThrow();
        assertEquals("mi-0123456789abcdef0", updatedServer.getManagedNodeId());
    }

    @Test
    void refusesToQueueScanWhenSsmCannotFindTheServer() throws Exception {
        mockMvc.perform(post("/api/v1/servers/{serverId}/scans", server.getServerId())
                        .cookie(serverCookie())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"checkTypes":["network.important-services"]}
                                """))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("SERVER_OFFLINE"));
    }

    @Test
    void mapsAwsAvailabilityLookupFailureToServerOffline() throws Exception {
        when(ssmService.findOnlineNodeForActivation("activation-id"))
                .thenThrow(new AwsSsmException("describeInstanceInformation",
                        SdkClientException.create("AWS is unavailable")));

        mockMvc.perform(post("/api/v1/servers/{serverId}/scans", server.getServerId())
                        .cookie(serverCookie())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"checkTypes":["network.important-services"]}
                                """))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("SERVER_OFFLINE"));
    }

    private String awaitReport(UUID scanId) throws Exception {
        long deadline = System.nanoTime() + java.time.Duration.ofSeconds(5).toNanos();
        String report = null;
        while (System.nanoTime() < deadline) {
            var response = mockMvc.perform(get("/api/v1/scans/{scanId}", scanId)
                            .cookie(serverCookie()))
                    .andExpect(status().isOk())
                    .andReturn()
                    .getResponse();
            report = response.getContentAsString();
            String status = JsonMapper.builder().build().readTree(report).get("status").asString();
            if ("completed".equals(status) || "partial".equals(status) || "failed".equals(status)) {
                return report;
            }
            Thread.sleep(25);
        }
        return report;
    }

    private Cookie serverCookie() {
        return new Cookie(tokenService.cookieName(server.getServerId()), cookieToken);
    }
}