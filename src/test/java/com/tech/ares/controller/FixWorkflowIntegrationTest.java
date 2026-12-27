package com.tech.ares.controller;

import com.tech.ares.entity.Finding;
import com.tech.ares.entity.Fix;
import com.tech.ares.entity.Server;
import com.tech.ares.enums.Severity;
import com.tech.ares.repository.CheckResultRepository;
import com.tech.ares.repository.FindingRepository;
import com.tech.ares.repository.FixRepository;
import com.tech.ares.repository.ScanRepository;
import com.tech.ares.repository.ServerRepository;
import com.tech.ares.security.ServerAccessTokenService;
import com.tech.ares.service.SsmService;
import jakarta.servlet.http.Cookie;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import tools.jackson.databind.json.JsonMapper;

import java.time.Duration;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
class FixWorkflowIntegrationTest {

    private static final String FIX_TYPE = "network.block-port";
    private static final String MANAGED_NODE_ID = "mi-0123456789abcdef0";

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ServerRepository serverRepository;

    @Autowired
    private ScanRepository scanRepository;

    @Autowired
    private CheckResultRepository checkResultRepository;

    @Autowired
    private FindingRepository findingRepository;

    @Autowired
    private FixRepository fixRepository;

    @Autowired
    private ServerAccessTokenService tokenService;

    @MockitoBean
    private SsmService ssmService;

    private Server server;
    private Finding finding;
    private String cookieToken;

    @BeforeEach
    void setUp() {
        fixRepository.deleteAll();
        findingRepository.deleteAll();
        checkResultRepository.deleteAll();
        scanRepository.deleteAll();
        serverRepository.deleteAll();

        cookieToken = tokenService.generateToken();
        server = new Server("fix-test", "activation-id", tokenService.hashToken(cookieToken));
        server.markOnline(MANAGED_NODE_ID);
        server = serverRepository.save(server);
        finding = findingRepository.save(new Finding(server.getServerId(), UUID.randomUUID(), UUID.randomUUID(),
                "ssh", 22, "tcp", "0.0.0.0", false, Severity.INFO,
                "Listening on 0.0.0.0:22/tcp", List.of(FIX_TYPE)));
    }

    @Test
    void startsFixAndReturnsItsPersistedCompletion() throws Exception {
        when(ssmService.findOnlineNodeForActivation("activation-id"))
                .thenReturn(Optional.of(new SsmService.ManagedNode(MANAGED_NODE_ID, "Online")));
        when(ssmService.sendBlockPortFix(MANAGED_NODE_ID, 22, "tcp")).thenReturn("fix-command-id");
        when(ssmService.waitForCommand("fix-command-id", MANAGED_NODE_ID))
                .thenReturn(new SsmService.CommandResult("Success", FIX_TYPE, 0, "", "",
                        JsonMapper.builder().build().readTree("{}"), null, true));

        String response = mockMvc.perform(post("/api/v1/findings/{findingId}/fixes", finding.getFindingId())
                        .cookie(serverCookie())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"fixType":"network.block-port"}
                                """))
                .andExpect(status().isAccepted())
                .andExpect(jsonPath("$.fixId").exists())
                .andReturn()
                .getResponse()
                .getContentAsString();
        UUID fixId = UUID.fromString(JsonMapper.builder().build().readTree(response).get("fixId").asString());

        var fixResponse = awaitFix(fixId);

        assertNotNull(fixResponse);
        assertEquals("completed", fixResponse.get("status").asString());
        assertEquals(finding.getFindingId().toString(), fixResponse.get("findingId").asString());
        assertEquals(FIX_TYPE, fixResponse.get("fixType").asString());
        verify(ssmService).sendBlockPortFix(MANAGED_NODE_ID, 22, "tcp");
    }

    @Test
    void persistsSsmDocumentFailureAsFailedFix() throws Exception {
        when(ssmService.findOnlineNodeForActivation("activation-id"))
                .thenReturn(Optional.of(new SsmService.ManagedNode(MANAGED_NODE_ID, "Online")));
        when(ssmService.sendBlockPortFix(MANAGED_NODE_ID, 22, "tcp")).thenReturn("fix-command-id");
        when(ssmService.waitForCommand("fix-command-id", MANAGED_NODE_ID))
                .thenReturn(new SsmService.CommandResult("Success", FIX_TYPE, 1, "", "",
                        JsonMapper.builder().build().readTree("{}"), "Firewall update failed", false));

        String response = mockMvc.perform(post("/api/v1/findings/{findingId}/fixes", finding.getFindingId())
                        .cookie(serverCookie())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"fixType":"network.block-port"}
                                """))
                .andExpect(status().isAccepted())
                .andReturn()
                .getResponse()
                .getContentAsString();
        UUID fixId = UUID.fromString(JsonMapper.builder().build().readTree(response).get("fixId").asString());

        var fixResponse = awaitFix(fixId);

        assertNotNull(fixResponse);
        assertEquals("failed", fixResponse.get("status").asString());
        assertEquals("Firewall update failed", fixResponse.get("errorMessage").asString());
    }

    @Test
    void refusesToDispatchTcp443EvenIfTheFindingAdvertisesIt() throws Exception {
        findingRepository.delete(finding);
        finding = findingRepository.save(new Finding(server.getServerId(), UUID.randomUUID(), UUID.randomUUID(),
                "https", 443, "tcp", "0.0.0.0", false, Severity.INFO,
                "Listening on 0.0.0.0:443/tcp", List.of(FIX_TYPE)));
        when(ssmService.findOnlineNodeForActivation("activation-id"))
                .thenReturn(Optional.of(new SsmService.ManagedNode(MANAGED_NODE_ID, "Online")));

        String response = mockMvc.perform(post("/api/v1/findings/{findingId}/fixes", finding.getFindingId())
                        .cookie(serverCookie())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"fixType":"network.block-port"}
                                """))
                .andExpect(status().isAccepted())
                .andReturn()
                .getResponse()
                .getContentAsString();
        UUID fixId = UUID.fromString(JsonMapper.builder().build().readTree(response).get("fixId").asString());

        var fixResponse = awaitFix(fixId);

        assertNotNull(fixResponse);
        assertEquals("failed", fixResponse.get("status").asString());
        verify(ssmService, never()).sendBlockPortFix(MANAGED_NODE_ID, 443, "tcp");
    }

    @Test
    void refusesToStartFixWhenServerIsOffline() throws Exception {
        when(ssmService.findOnlineNodeForActivation("activation-id")).thenReturn(Optional.empty());

        mockMvc.perform(post("/api/v1/findings/{findingId}/fixes", finding.getFindingId())
                        .cookie(serverCookie())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"fixType":"network.block-port"}
                                """))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("SERVER_OFFLINE"));

        assertEquals(0, fixRepository.count());
    }

    @Test
    void refusesToStartFixWhileAnotherJobIsActiveForServer() throws Exception {
        fixRepository.save(new Fix(server.getServerId(), finding.getFindingId(), FIX_TYPE));

        mockMvc.perform(post("/api/v1/findings/{findingId}/fixes", finding.getFindingId())
                        .cookie(serverCookie())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"fixType":"network.block-port"}
                                """))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("JOB_IN_PROGRESS"));
    }

    @Test
    void rejectsFixTypeNotAvailableForFinding() throws Exception {
        mockMvc.perform(post("/api/v1/findings/{findingId}/fixes", finding.getFindingId())
                        .cookie(serverCookie())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"fixType":"system.reboot"}
                                """))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("INVALID_REQUEST"));
    }

    private tools.jackson.databind.JsonNode awaitFix(UUID fixId) throws Exception {
        long deadline = System.nanoTime() + Duration.ofSeconds(5).toNanos();
        tools.jackson.databind.JsonNode response = null;
        while (System.nanoTime() < deadline) {
            String body = mockMvc.perform(get("/api/v1/fixes/{fixId}", fixId).cookie(serverCookie()))
                    .andExpect(status().isOk())
                    .andReturn()
                    .getResponse()
                    .getContentAsString();
            response = JsonMapper.builder().build().readTree(body);
            String status = response.get("status").asString();
            if ("completed".equals(status) || "failed".equals(status)) {
                return response;
            }
            Thread.sleep(25);
        }
        return response;
    }

    private Cookie serverCookie() {
        return new Cookie(tokenService.cookieName(server.getServerId()), cookieToken);
    }
}