import type { Finding, Scan, Severity } from "@/lib/api";
import { CHECK_TYPE } from "@/lib/api";
import { shortId } from "@/lib/format";

export const SEVERITY_ORDER: Record<Severity, number> = {
  info: 0,
  low: 1,
  medium: 2,
  high: 3,
  critical: 4,
};

export const BLOCK_PORT_FIX_TYPE = "network.block-port";

export type ExposureKind = "public" | "private" | "loopback" | "blocked";

export const EXPOSURE_LABEL: Record<ExposureKind, string> = {
  public: "Publicly listening",
  private: "Private interface",
  loopback: "Local only",
  blocked: "Blocked by firewall",
};

export const EXPOSURE_GLOSS: Record<ExposureKind, string> = {
  public: "Reachable from outside this server",
  private: "Reachable on a network interface",
  loopback: "Reachable only from inside this server",
  blocked: "Firewall rule denies inbound traffic",
};

const SEVERITY_LABEL: Record<Severity, string> = {
  critical: "Critical",
  high: "High",
  medium: "Medium",
  low: "Low",
  info: "Info",
};

export function severityLabel(severity: Severity): string {
  return SEVERITY_LABEL[severity];
}

function bareAddress(address: string): string {
  const trimmed = address.trim().toLowerCase();
  if (trimmed.startsWith("[") && trimmed.endsWith("]")) {
    return trimmed.slice(1, -1);
  }
  return trimmed;
}

export function isLoopbackAddress(address: string): boolean {
  const a = bareAddress(address);
  return a === "::1" || a === "localhost" || a.startsWith("127.");
}

export function isWildcardAddress(address: string): boolean {
  const a = bareAddress(address);
  return a === "0.0.0.0" || a === "::" || a === "*";
}

export function exposureOf(finding: Pick<Finding, "blocked" | "listenAddress">): ExposureKind {
  if (finding.blocked) return "blocked";
  const address = finding.listenAddress.trim();
  if (isLoopbackAddress(address)) return "loopback";
  if (isWildcardAddress(address)) return "public";
  return "private";
}

export function isProtectedPort(finding: Pick<Finding, "port" | "protocol">): boolean {
  return finding.port === 443 && finding.protocol.toLowerCase() === "tcp";
}

export function canOfferFix(finding: Finding): boolean {
  return (
    !finding.blocked &&
    !isProtectedPort(finding) &&
    finding.availableFixTypes.includes(BLOCK_PORT_FIX_TYPE)
  );
}

export function compareFindings(a: Finding, b: Finding): number {
  const severity = SEVERITY_ORDER[b.severity] - SEVERITY_ORDER[a.severity];
  if (severity !== 0) return severity;
  if (a.blocked !== b.blocked) return a.blocked ? 1 : -1;
  const aPublic = exposureOf(a) === "public" ? 0 : 1;
  const bPublic = exposureOf(b) === "public" ? 0 : 1;
  if (aPublic !== bPublic) return aPublic - bPublic;
  if (a.port !== b.port) return a.port - b.port;
  const serviceCmp = a.serviceName.localeCompare(b.serviceName);
  if (serviceCmp !== 0) return serviceCmp;
  return a.listenAddress.localeCompare(b.listenAddress);
}

export function sortFindings(findings: Finding[]): Finding[] {
  return [...findings].sort(compareFindings);
}

export function scanFindings(scan: Scan | null): Finding[] {
  if (!scan) return [];
  return scan.checkResults.flatMap((result) => result.findings);
}

export type VerdictLevel = "high" | "attention" | "protected";

export interface Verdict {
  level: VerdictLevel;
  label: string;
}

export function computeVerdict(findings: Finding[]): Verdict {
  const open = findings.filter((finding) => !finding.blocked);
  if (open.some((finding) => finding.severity === "critical" || finding.severity === "high")) {
    return { level: "high", label: "HIGH RISK" };
  }
  if (open.some((finding) => finding.severity === "medium" || finding.severity === "low")) {
    return { level: "attention", label: "ATTENTION" };
  }
  return { level: "protected", label: "PROTECTED" };
}

export interface RiskSummary {
  total: number;
  critical: number;
  high: number;
  medium: number;
  low: number;
  info: number;
  criticalHighUnblocked: number;
  publicListeners: number;
  blockedByFirewall: number;
  pendingFixes: number;
  loopback: number;
  fixable: number;
}

export function summarize(findings: Finding[]): RiskSummary {
  const summary: RiskSummary = {
    total: findings.length,
    critical: 0,
    high: 0,
    medium: 0,
    low: 0,
    info: 0,
    criticalHighUnblocked: 0,
    publicListeners: 0,
    blockedByFirewall: 0,
    pendingFixes: 0,
    loopback: 0,
    fixable: 0,
  };
  for (const finding of findings) {
    summary[finding.severity] += 1;
    if (!finding.blocked && (finding.severity === "critical" || finding.severity === "high")) {
      summary.criticalHighUnblocked += 1;
    }
    const exposure = exposureOf(finding);
    if (exposure === "public") summary.publicListeners += 1;
    if (exposure === "loopback") summary.loopback += 1;
    if (finding.blocked) summary.blockedByFirewall += 1;
    if (canOfferFix(finding)) {
      summary.pendingFixes += 1;
      summary.fixable += 1;
    }
  }
  return summary;
}

const SERVICE_NAMES: Record<string, string> = {
  ssh: "SSH",
  sshd: "SSH",
  http: "HTTP",
  httpd: "Apache HTTP",
  apache: "Apache HTTP",
  apache2: "Apache HTTP",
  nginx: "nginx",
  https: "HTTPS",
  dns: "DNS",
  named: "DNS",
  smtp: "SMTP",
  ftp: "FTP",
  telnet: "Telnet",
  mysql: "MySQL",
  mysqld: "MySQL",
  postgres: "PostgreSQL",
  postgresql: "PostgreSQL",
  mongodb: "MongoDB",
  mongod: "MongoDB",
  redis: "Redis",
  "redis-server": "Redis",
  docker: "Docker",
  dockerd: "Docker",
  elasticsearch: "Elasticsearch",
  memcached: "Memcached",
};

export function displayServiceName(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return "Service";
  const mapped = SERVICE_NAMES[trimmed.toLowerCase()];
  if (mapped) return mapped;
  return trimmed.charAt(0).toUpperCase() + trimmed.slice(1);
}

export function formatSocket(
  listenAddress: string,
  port: number,
  protocol: string,
): string {
  const address = listenAddress.trim();
  const host =
    address.includes(":") && !address.startsWith("[") ? `[${address}]` : address;
  return `${host}:${port}/${protocol}`;
}

export function socketLabel(finding: Finding): string {
  return formatSocket(finding.listenAddress, finding.port, finding.protocol);
}

export function groupKeyOf(finding: Finding): string {
  return `${finding.serviceName.trim().toLowerCase()}|${finding.port}|${finding.protocol.toLowerCase()}`;
}

export interface FindingGroup {
  key: string;
  serviceName: string;
  serviceLabel: string;
  port: number;
  protocol: string;
  findings: Finding[];
  primary: Finding;
  fixTarget: Finding | null;
  maxSeverity: Severity;
  exposure: ExposureKind;
  addresses: string[];
  sockets: string[];
}

export function groupExposure(findings: Finding[]): ExposureKind | null {
  if (findings.length === 0) return null;
  const open = findings.filter((finding) => !finding.blocked);
  if (open.some((finding) => exposureOf(finding) === "public")) return "public";
  if (open.some((finding) => exposureOf(finding) === "private")) return "private";
  if (open.some((finding) => exposureOf(finding) === "loopback")) return "loopback";
  return "blocked";
}

export function groupFindings(findings: Finding[]): FindingGroup[] {
  const map = new Map<string, Finding[]>();
  for (const finding of findings) {
    const key = groupKeyOf(finding);
    const list = map.get(key);
    if (list) list.push(finding);
    else map.set(key, [finding]);
  }
  const groups: FindingGroup[] = [];
  for (const [key, raw] of map) {
    const members = sortFindings(raw);
    const primary = members[0];
    const maxSeverity = members.reduce<Severity>(
      (max, finding) =>
        SEVERITY_ORDER[finding.severity] > SEVERITY_ORDER[max] ? finding.severity : max,
      "info",
    );
    groups.push({
      key,
      serviceName: primary.serviceName,
      serviceLabel: displayServiceName(primary.serviceName),
      port: primary.port,
      protocol: primary.protocol,
      findings: members,
      primary,
      fixTarget: members.find(canOfferFix) ?? null,
      maxSeverity,
      exposure: groupExposure(members) ?? "blocked",
      addresses: members.map((finding) => finding.listenAddress),
      sockets: members.map(socketLabel),
    });
  }
  groups.sort((a, b) => compareFindings(a.primary, b.primary));
  return groups;
}

export function groupSocketText(group: Pick<FindingGroup, "sockets">): string {
  return group.sockets.join(" · ");
}

export function pickPriorityFinding(findings: Finding[]): Finding | null {
  const candidates = findings.filter(
    (finding) => !finding.blocked && exposureOf(finding) !== "loopback",
  );
  if (candidates.length === 0) return null;
  return sortFindings(candidates)[0];
}

export function pickNextFixable(findings: Finding[]): Finding | null {
  const candidates = findings.filter(canOfferFix);
  if (candidates.length === 0) return null;
  return sortFindings(candidates)[0];
}

export function publicAddressPhrase(findings: Finding[]): string {
  let hasV4 = false;
  let hasV6 = false;
  let other: string | null = null;
  for (const finding of findings) {
    if (finding.blocked) continue;
    const address = bareAddress(finding.listenAddress);
    if (address === "0.0.0.0" || address === "*") hasV4 = true;
    else if (address === "::") hasV6 = true;
    else if (!isLoopbackAddress(address)) other = finding.listenAddress.trim();
  }
  if (hasV4 && hasV6) return "on IPv4 and IPv6";
  if (hasV4) return "on IPv4";
  if (hasV6) return "on IPv6";
  if (other) return `on ${other}`;
  return "on this server";
}

export function headlineFor(
  scan: Scan | null,
  findings: Finding[],
  verdict: Verdict,
  priority: Finding | null,
): string {
  if (!scan) return "";
  if (scan.status === "failed") return "The scan didn’t finish. Nothing was verified.";
  if (findings.length === 0) return "No exposed services were found in this scan.";
  if (verdict.level === "protected") return "No high-risk public services found.";
  if (!priority) return "Review the findings from this scan.";
  const service = displayServiceName(priority.serviceName);
  const exposure = exposureOf(priority);
  if (exposure === "public") {
    const key = groupKeyOf(priority);
    const group = findings.filter((f) => groupKeyOf(f) === key);
    return `${service} is publicly listening ${publicAddressPhrase(group)}.`;
  }
  if (exposure === "private") {
    return `${service} is listening on ${socketLabel(priority)}.`;
  }
  return `${service} is listening on port ${priority.port}/${priority.protocol}.`;
}

type ServiceKey =
  | "ssh"
  | "docker"
  | "redis"
  | "mongodb"
  | "elasticsearch"
  | "memcached"
  | "ftp"
  | "telnet"
  | "database"
  | "smtp"
  | "http"
  | "https"
  | "generic";

function classifyService(finding: Pick<Finding, "serviceName" | "port">): ServiceKey {
  const name = finding.serviceName.trim().toLowerCase();
  if (name === "ssh" || name === "sshd" || finding.port === 22) return "ssh";
  if (name === "docker" || name === "dockerd" || finding.port === 2375 || finding.port === 2376) {
    return "docker";
  }
  if (name === "redis" || name === "redis-server" || finding.port === 6379) return "redis";
  if (name === "mongodb" || name === "mongod" || finding.port === 27017) return "mongodb";
  if (name === "elasticsearch" || finding.port === 9200) return "elasticsearch";
  if (name === "memcached" || finding.port === 11211) return "memcached";
  if (name === "ftp" || finding.port === 21) return "ftp";
  if (name === "telnet" || finding.port === 23) return "telnet";
  if (
    name === "mysql" ||
    name === "mysqld" ||
    name === "postgres" ||
    name === "postgresql" ||
    name === "mongodb" ||
    finding.port === 3306 ||
    finding.port === 5432 ||
    finding.port === 1433
  ) {
    return "database";
  }
  if (name === "smtp" || finding.port === 25) return "smtp";
  if (finding.port === 443 || finding.port === 8443) return "https";
  if (name === "http" || name === "nginx" || name === "httpd" || finding.port === 80 || finding.port === 8080) {
    return "http";
  }
  return "generic";
}

const WHY_IT_MATTERS: Record<ServiceKey, string> = {
  ssh: "SSH is the remote login door to this server. A publicly reachable SSH port is scanned continuously by bots trying passwords and known keys. One weak credential or leaked key exposes full control of the machine.",
  docker:
    "An exposed Docker daemon API is effectively root access to the host: anyone who can reach it can start containers, mount host paths and take over the server.",
  redis:
    "Redis is built for trusted networks. Exposed to the internet it lets anyone read or overwrite data and, depending on configuration, run commands on the host.",
  mongodb:
    "A public MongoDB port exposes your database to unauthorized reads, writes and ransomware scripts unless strong authentication is guaranteed.",
  elasticsearch:
    "Elasticsearch has no authentication by default. An open port exposes every indexed document and cluster control.",
  memcached:
    "Memcached is unauthenticated by default. Exposed publicly it leaks cached data and can be abused for amplification attacks.",
  ftp: "FTP sends usernames, passwords and files in clear text. Exposed publicly, credentials are easy to intercept.",
  telnet:
    "Telnet is an unencrypted remote shell. Credentials and keystrokes travel in plain text across the network.",
  database:
    "Database ports should be reachable only by the application, not by the internet. A public database port invites credential brute force and direct data theft.",
  smtp: "An open mail port can be abused for spam relay or address harvesting unless it truly is a public mail server.",
  http: "Unencrypted web services send traffic in clear text and widen the surface that scanners and attackers can probe.",
  https:
    "HTTPS is expected to be public, but every open service is still attack surface. Keep it patched and expose only what you need.",
  generic:
    "This service is reachable from outside the server. Every public listener is something an attacker can probe; if it is not meant for the internet, closing it shrinks your attack surface.",
};

export function whyItMatters(finding: Finding): string {
  if (finding.blocked) {
    return "ARES blocked this port with a firewall rule. The service may still be running, which is why it is reported as Blocked by firewall instead of open.";
  }
  const exposure = exposureOf(finding);
  if (exposure === "loopback") {
    return "This service only accepts connections from inside the server itself, so it is not reachable from the network.";
  }
  const key = classifyService(finding);
  if (exposure === "private" && (key === "ssh" || key === "database" || key === "generic")) {
    return `${displayServiceName(finding.serviceName)} is listening on a network interface. It is not open to the whole internet, but anything on that network can reach it.`;
  }
  return WHY_IT_MATTERS[key];
}

export function fixActionText(finding: Pick<Finding, "port" | "protocol">): string {
  return `Block inbound ${finding.port}/${finding.protocol}`;
}

function isSshLike(finding: Pick<Finding, "serviceName" | "port">): boolean {
  const name = finding.serviceName.trim().toLowerCase();
  return name === "ssh" || name === "sshd" || finding.port === 22;
}

export function fixImpactWarning(
  finding: Finding,
  serverName: string,
): string {
  if (isProtectedPort(finding)) {
    return "TCP 443 is protected by ARES because blocking it could cut off the SSM agent.";
  }
  if (isSshLike(finding)) {
    return `Blocking inbound ${finding.port}/${finding.protocol} can cut off SSH access to ${serverName}. Make sure you have another way in before approving.`;
  }
  return `Blocking inbound ${finding.port}/${finding.protocol} will cut off every client that connects to this port on ${serverName}, including legitimate ones.`;
}

export function fixAcknowledgement(
  finding: Pick<Finding, "port" | "protocol" | "serviceName">,
  serverName: string,
): string {
  const impact = isSshLike(finding) ? " and that SSH access may be cut off" : "";
  return `I understand this blocks inbound ${finding.port}/${finding.protocol} on ${serverName}${impact}.`;
}

export function fixEligibilityNote(finding: Finding): string | null {
  if (canOfferFix(finding)) return null;
  if (finding.blocked) return "Already blocked by firewall — nothing to approve.";
  if (isProtectedPort(finding)) {
    return "TCP 443 is protected: blocking it could cut off the SSM agent, so ARES never auto-blocks it.";
  }
  if (!finding.availableFixTypes.includes(BLOCK_PORT_FIX_TYPE)) {
    return "No automated fix is offered for this finding. Review it with your own runbook.";
  }
  return null;
}

export interface VerificationOutcome {
  verified: boolean;
  matches: Finding[];
  reason: string | null;
}

export function evaluateVerification(
  targetBefore: Finding | null,
  afterScan: Scan,
): VerificationOutcome {
  if (!targetBefore) {
    return {
      verified: false,
      matches: [],
      reason: "The finding being fixed is no longer available for comparison.",
    };
  }
  const key = groupKeyOf(targetBefore);
  const matches = scanFindings(afterScan).filter((finding) => groupKeyOf(finding) === key);
  if (afterScan.status === "failed") {
    return {
      verified: false,
      matches,
      reason: "The verification scan failed before it could confirm anything.",
    };
  }
  const relevant = afterScan.checkResults.find((result) => result.checkType === CHECK_TYPE);
  if (!relevant || relevant.status !== "completed") {
    const detail = relevant?.errorMessage?.trim();
    return {
      verified: false,
      matches,
      reason: detail
        ? `The verification check did not complete: ${detail}`
        : "The verification check did not complete, so the firewall block is not confirmed.",
    };
  }
  if (matches.length === 0) {
    return {
      verified: false,
      matches,
      reason:
        "The verification scan no longer reports this listener, so ARES cannot confirm the firewall block.",
    };
  }
  if (!matches.every((finding) => finding.blocked)) {
    return {
      verified: false,
      matches,
      reason: "The verification scan still reports this port as reachable.",
    };
  }
  return { verified: true, matches, reason: null };
}

export function findGroupListeners(scan: Scan | null, target: Finding | null): Finding[] {
  if (!scan || !target) return [];
  const key = groupKeyOf(target);
  return sortFindings(scanFindings(scan).filter((finding) => groupKeyOf(finding) === key));
}

export interface VerificationSide {
  scanId: string;
  finishedAt: string | null;
  severity: Severity;
  exposure: ExposureKind | null;
  listeners: Finding[];
  criticalHigh: number;
}

export interface VerificationComparison {
  key: string;
  serviceName: string;
  serviceLabel: string;
  port: number;
  protocol: string;
  before: VerificationSide;
  after: VerificationSide;
  verified: boolean;
  reason: string | null;
  scanSummaryBefore: RiskSummary;
  scanSummaryAfter: RiskSummary;
}

function sideOf(scan: Scan, listeners: Finding[]): VerificationSide {
  const severity = listeners.reduce<Severity>(
    (max, finding) =>
      SEVERITY_ORDER[finding.severity] > SEVERITY_ORDER[max] ? finding.severity : max,
    "info",
  );
  return {
    scanId: scan.scanId,
    finishedAt: scan.finishedAt,
    severity,
    exposure: groupExposure(listeners),
    listeners,
    criticalHigh: listeners.filter(
      (finding) =>
        !finding.blocked && (finding.severity === "critical" || finding.severity === "high"),
    ).length,
  };
}

export function buildVerificationComparison(
  beforeScan: Scan,
  afterScan: Scan,
  targetFindingId: string | null,
): VerificationComparison | null {
  const beforeFindings = scanFindings(beforeScan);
  const target =
    (targetFindingId
      ? beforeFindings.find((finding) => finding.findingId === targetFindingId)
      : null) ?? null;
  if (!target) return null;
  const key = groupKeyOf(target);
  const beforeListeners = sortFindings(
    beforeFindings.filter((finding) => groupKeyOf(finding) === key),
  );
  const afterListeners = sortFindings(
    scanFindings(afterScan).filter((finding) => groupKeyOf(finding) === key),
  );
  const outcome = evaluateVerification(target, afterScan);
  return {
    key,
    serviceName: target.serviceName,
    serviceLabel: displayServiceName(target.serviceName),
    port: target.port,
    protocol: target.protocol,
    before: sideOf(beforeScan, beforeListeners),
    after: sideOf(afterScan, afterListeners),
    verified: outcome.verified,
    reason: outcome.reason,
    scanSummaryBefore: summarize(beforeFindings),
    scanSummaryAfter: summarize(scanFindings(afterScan)),
  };
}

export function scanMetaLine(scan: Scan): string {
  return `scan ${shortId(scan.scanId)}`;
}

export function findingTitle(finding: Finding): string {
  return `${displayServiceName(finding.serviceName)} · ${socketLabel(finding)}`;
}

export function unblockedRiskyFindings(findings: Finding[], limit = 3): Finding[] {
  return sortFindings(findings.filter((finding) => !finding.blocked)).slice(0, limit);
}
