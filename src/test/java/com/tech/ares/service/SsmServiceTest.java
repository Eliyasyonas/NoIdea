package com.tech.ares.service;

import com.tech.ares.aws.AwsSsmService;
import com.tech.ares.aws.command.SsmCommandService;
import com.tech.ares.aws.exception.AwsSsmException;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.json.JsonMapper;
import software.amazon.awssdk.core.exception.SdkClientException;
import software.amazon.awssdk.services.ssm.SsmClient;
import software.amazon.awssdk.services.ssm.model.Command;
import software.amazon.awssdk.services.ssm.model.CreateActivationRequest;
import software.amazon.awssdk.services.ssm.model.DescribeInstanceInformationRequest;
import software.amazon.awssdk.services.ssm.model.DescribeInstanceInformationResponse;
import software.amazon.awssdk.services.ssm.model.GetCommandInvocationRequest;
import software.amazon.awssdk.services.ssm.model.GetCommandInvocationResponse;
import software.amazon.awssdk.services.ssm.model.InstanceInformation;
import software.amazon.awssdk.services.ssm.model.SendCommandRequest;
import software.amazon.awssdk.services.ssm.model.SendCommandResponse;
import software.amazon.awssdk.services.ssm.model.PingStatus;

import java.util.List;
import java.util.Map;
import java.util.concurrent.atomic.AtomicReference;
import java.util.function.Consumer;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.doAnswer;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

class SsmServiceTest {

    private SsmClient ssmClient;
    private SsmService ssmService;
    private SsmCommandService commandService;

    @BeforeEach
    void setUp() {
        ssmClient = mock(SsmClient.class);
        commandService = new SsmCommandService(ssmClient, JsonMapper.builder().build());
        ssmService = new AwsSsmService(ssmClient, "AresHybridRole", "us-east-1", commandService);
    }

    @Test
    void createsSingleUseActivationAndUbuntuRegistrationCommand() {
        when(ssmClient.createActivation(any(CreateActivationRequest.class)))
                .thenReturn(software.amazon.awssdk.services.ssm.model.CreateActivationResponse.builder()
                        .activationId("activation-id")
                        .activationCode("activation-code")
                        .build());

        SsmService.RegistrationActivation activation = ssmService.createActivation();

        assertEquals("activation-id", activation.activationId());
        assertTrue(activation.expiresAt().isAfter(java.time.Instant.now()));
        assertTrue(activation.command().contains("-register -code 'activation-code' -id 'activation-id' -region 'us-east-1'"));
        assertTrue(activation.command().contains("systemctl stop snap.amazon-ssm-agent.amazon-ssm-agent.service"));
        assertTrue(activation.command().contains("systemctl start snap.amazon-ssm-agent.amazon-ssm-agent.service"));

        var request = org.mockito.ArgumentCaptor.forClass(CreateActivationRequest.class);
        verify(ssmClient).createActivation(request.capture());
        assertEquals("AresHybridRole", request.getValue().iamRole());
        assertEquals(1, request.getValue().registrationLimit());
        assertNotNull(request.getValue().expirationDate());
    }

    @Test
    void sendsOnlyTheFixedImportantServicesDocument() {
        AtomicReference<SendCommandRequest> sentRequest = stubSendCommand();

        String commandId = commandService.sendImportantServicesCheck("mi-0123456789abcdef0");

        assertEquals("command-id", commandId);
        assertEquals("Checker-Check-ImportantServices", sentRequest.get().documentName());
        assertEquals(List.of("mi-0123456789abcdef0"), sentRequest.get().instanceIds());
        assertTrue(sentRequest.get().parameters().isEmpty());
    }

    @Test
    void findsOnlineManagedNodeByActivationId() {
        when(ssmClient.describeInstanceInformation(any(DescribeInstanceInformationRequest.class)))
                .thenReturn(DescribeInstanceInformationResponse.builder()
                        .instanceInformationList(InstanceInformation.builder()
                                .activationId("activation-id")
                                .instanceId("mi-0123456789abcdef0")
                                .pingStatus(PingStatus.ONLINE)
                                .build())
                        .build());

        var managedNode = ssmService.findOnlineNodeForActivation("activation-id");

        assertTrue(managedNode.isPresent());
        assertEquals("mi-0123456789abcdef0", managedNode.orElseThrow().instanceId());
        var request = org.mockito.ArgumentCaptor.forClass(DescribeInstanceInformationRequest.class);
        verify(ssmClient).describeInstanceInformation(request.capture());
        assertTrue(request.getValue().filters().stream()
                .anyMatch(filter -> filter.key().equals("ActivationIds") && filter.values().contains("activation-id")));
        assertTrue(request.getValue().filters().stream()
                .anyMatch(filter -> filter.key().equals("PingStatus") && filter.values().contains("Online")));
    }

    @Test
    void sendsValidatedBlockPortParametersAndProtectsSsmPort() {
        AtomicReference<SendCommandRequest> sentRequest = stubSendCommand();

        commandService.sendBlockPortFix("mi-0123456789abcdef0", 8443, "TCP");

        assertEquals("Checker-Fix-BlockPort", sentRequest.get().documentName());
        assertEquals(Map.of("port", List.of("8443"), "protocol", List.of("tcp")), sentRequest.get().parameters());
        assertThrows(IllegalArgumentException.class,
                () -> commandService.sendBlockPortFix("mi-0123456789abcdef0", 443, "tcp"));
        assertThrows(IllegalArgumentException.class,
                () -> commandService.sendBlockPortFix("mi-0123456789abcdef0", 65_536, "tcp"));
    }

    @Test
    void rejectsSsmPortBeforeSendingAnyFix() {
        assertThrows(IllegalArgumentException.class,
                () -> commandService.sendBlockPortFix("mi-0123456789abcdef0", 443, "tcp"));

        verifyNoInteractions(ssmClient);
    }

    @Test
    void parsesSuccessfulSsmDocumentEnvelope() throws InterruptedException {
        when(ssmClient.getCommandInvocation(any(GetCommandInvocationRequest.class)))
                .thenReturn(GetCommandInvocationResponse.builder()
                        .status("Success")
                        .responseCode(0)
                        .standardOutputContent("{\"schemaVersion\":1,\"type\":\"network.important-services\",\"success\":true,\"data\":[],\"error\":null}")
                        .standardErrorContent("")
                        .build());

        SsmService.CommandResult result = commandService.waitForCommand("command-id", "mi-0123456789abcdef0");

        assertTrue(result.success());
        assertEquals("Success", result.status());
        assertEquals("network.important-services", result.type());
        assertTrue(result.data().isArray());
        assertEquals(0, result.responseCode());
    }

    @Test
    void treatsMalformedSsmDocumentOutputAsFailure() throws InterruptedException {
        when(ssmClient.getCommandInvocation(any(GetCommandInvocationRequest.class)))
                .thenReturn(GetCommandInvocationResponse.builder()
                        .status("Success")
                        .standardOutputContent("{\"schemaVersion\":1,\"success\":")
                        .build());

        SsmService.CommandResult result = commandService.waitForCommand("command-id", "mi-0123456789abcdef0");

        assertFalse(result.success());
        assertTrue(result.error().contains("invalid or truncated JSON"));
    }

    @Test
    void wrapsSsmCommandErrorsInAwsException() {
        doThrow(SdkClientException.create("Network unavailable"))
                .when(ssmClient).sendCommand(org.mockito.ArgumentMatchers.<Consumer<SendCommandRequest.Builder>>any());

        AwsSsmException exception = assertThrows(AwsSsmException.class,
                () -> commandService.sendImportantServicesCheck("mi-0123456789abcdef0"));

        assertEquals("sendCommand", exception.operation());
        assertEquals("Network unavailable", exception.getCause().getMessage());
    }

    private AtomicReference<SendCommandRequest> stubSendCommand() {
        AtomicReference<SendCommandRequest> sentRequest = new AtomicReference<>();
        doAnswer(invocation -> {
            Consumer<SendCommandRequest.Builder> requestConsumer = invocation.getArgument(0);
            SendCommandRequest.Builder requestBuilder = SendCommandRequest.builder();
            requestConsumer.accept(requestBuilder);
            sentRequest.set(requestBuilder.build());
            return SendCommandResponse.builder()
                    .command(Command.builder().commandId("command-id").build())
                    .build();
        }).when(ssmClient).sendCommand(org.mockito.ArgumentMatchers.<Consumer<SendCommandRequest.Builder>>any());
        return sentRequest;
    }
}