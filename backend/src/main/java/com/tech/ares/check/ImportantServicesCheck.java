package com.tech.ares.check;

import com.tech.ares.entity.Server;
import com.tech.ares.enums.Severity;
import com.tech.ares.service.SsmService;
import org.springframework.stereotype.Component;
import tools.jackson.databind.JsonNode;

import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Set;

@Component
public class ImportantServicesCheck implements Check {

    private static final String CHECK_TYPE = "network.important-services";
    private static final String BLOCK_PORT_FIX = "network.block-port";
    private static final Set<String> SUPPORTED_PROTOCOLS = Set.of("tcp", "udp");

    private final SsmService ssmService;

    public ImportantServicesCheck(SsmService ssmService) {
        this.ssmService = ssmService;
    }

    @Override
    public String checkType() {
        return CHECK_TYPE;
    }

    @Override
    public List<FindingData> execute(Server server) throws InterruptedException {
        String commandId = ssmService.sendImportantServicesCheck(server.getManagedNodeId());
        SsmService.CommandResult result = ssmService.waitForCommand(commandId, server.getManagedNodeId());
        if (!result.success()) {
            throw new IllegalStateException(result.error() == null ? "SSM check command failed" : result.error());
        }
        if (!CHECK_TYPE.equals(result.type())) {
            throw new IllegalStateException("SSM returned output for an unexpected check type");
        }

        JsonNode data = result.data();
        if (data == null || !data.isArray()) {
            throw new IllegalStateException("SSM check data must be a JSON array");
        }

        List<FindingData> findings = new ArrayList<>();
        for (JsonNode item : data) {
            findings.add(parseFinding(item));
        }
        return List.copyOf(findings);
    }

    private FindingData parseFinding(JsonNode item) {
        if (item == null || !item.isObject()) {
            throw new IllegalStateException("SSM check returned an invalid service finding");
        }
        JsonNode serviceName = item.get("serviceName");
        JsonNode port = item.get("port");
        JsonNode protocol = item.get("protocol");
        JsonNode listenAddress = item.get("listenAddress");
        JsonNode blocked = item.get("blocked");
        if (serviceName == null || !serviceName.isString() || serviceName.asString().isBlank()
                || port == null || !port.isIntegralNumber()
                || protocol == null || !protocol.isString()
                || listenAddress == null || !listenAddress.isString() || listenAddress.asString().isBlank()
                || blocked == null || !blocked.isBoolean()) {
            throw new IllegalStateException("SSM check returned an invalid service finding");
        }

        int portNumber = port.asInt();
        String normalizedProtocol = protocol.asString().toLowerCase(Locale.ROOT);
        if (portNumber < 1 || portNumber > 65_535 || !SUPPORTED_PROTOCOLS.contains(normalizedProtocol)) {
            throw new IllegalStateException("SSM check returned an invalid port or protocol");
        }

        boolean isBlocked = blocked.asBoolean();
        List<String> availableFixTypes = !isBlocked && !(portNumber == 443 && normalizedProtocol.equals("tcp"))
                ? List.of(BLOCK_PORT_FIX)
                : List.of();
        String evidence = "Listening on %s:%d/%s".formatted(
                listenAddress.asString(), portNumber, normalizedProtocol);
        return new FindingData(serviceName.asString(), portNumber, normalizedProtocol,
                listenAddress.asString(), isBlocked, Severity.INFO, evidence, availableFixTypes);
    }
}