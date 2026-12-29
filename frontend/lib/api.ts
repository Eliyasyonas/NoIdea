export type ServerStatus = "pending" | "online" | "offline";
export type ScanStatus = "queued" | "running" | "completed" | "partial" | "failed";
export type CheckStatus = "queued" | "running" | "completed" | "failed";
export type FixStatus = "queued" | "running" | "completed" | "failed";
export type Severity = "info" | "low" | "medium" | "high" | "critical";
export type AiMessageRole = "SYSTEM" | "USER" | "ASSISTANT";

export interface Server {
  serverId: string;
  name: string;
  status: ServerStatus;
}

export interface ServerRegistration {
  serverId: string;
  command: string;
  expiresAt: string;
}

export interface Finding {
  findingId: string;
  serviceName: string;
  port: number;
  protocol: "tcp" | "udp";
  listenAddress: string;
  blocked: boolean;
  severity: Severity;
  evidence: string;
  availableFixTypes: string[];
}

export interface CheckResult {
  checkType: string;
  status: CheckStatus;
  errorMessage: string | null;
  findings: Finding[];
}

export interface Scan {
  scanId: string;
  serverId: string;
  status: ScanStatus;
  startedAt: string | null;
  finishedAt: string | null;
  checkResults: CheckResult[];
}

export interface ScanAccepted {
  scanId: string;
}

export interface Fix {
  fixId: string;
  findingId: string;
  fixType: string;
  status: FixStatus;
  errorMessage: string | null;
}

export interface FixAccepted {
  fixId: string;
}

export interface AiMessage {
  role: AiMessageRole;
  content: string;
}

export interface AiOverviewRisk {
  findingId: string;
  title: string;
  whyItMatters: string;
  businessImpact: string;
}

export interface AiOverviewFixFirst {
  findingId: string;
  action: string;
  fixType: string | null;
  effort: string;
}

export interface AiOverview {
  scanId: string;
  headline: string;
  summary: string;
  riskLevel: string;
  topRisks: AiOverviewRisk[];
  fixFirst: AiOverviewFixFirst[];
  positiveSignals: string[];
  nextSteps: string[];
  limitations: string[];
  generatedAt: string;
  cached: boolean;
  source: string;
}

export interface AiChatResult {
  scanId: string;
  content: string;
  referencedFindingIds: string[];
}

export const CHECK_TYPE = "network.important-services";
export const CHECK_TYPES = [CHECK_TYPE] as const;
export const BLOCK_PORT_FIX = "network.block-port";

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
  }
}

interface RequestOptions {
  method?: "GET" | "POST";
  body?: unknown;
}

export async function apiRequest<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const hasBody = options.body !== undefined;
  let response: Response;
  try {
    response = await fetch(path, {
      method: options.method ?? "GET",
      credentials: "include",
      cache: "no-store",
      headers: hasBody
        ? { Accept: "application/json", "Content-Type": "application/json" }
        : { Accept: "application/json" },
      body: hasBody ? JSON.stringify(options.body) : undefined,
    });
  } catch {
    throw new ApiError(
      0,
      "NETWORK_ERROR",
      "Could not reach the ARES API. Check that the backend is running and reachable.",
    );
  }

  const text = await response.text().catch(() => "");
  let parsed: unknown = null;
  if (text) {
    try {
      parsed = JSON.parse(text);
    } catch {
      parsed = null;
    }
  }

  if (!response.ok) {
    const body =
      parsed && typeof parsed === "object" ? (parsed as Record<string, unknown>) : {};
    const code = typeof body.code === "string" ? body.code : `HTTP_${response.status}`;
    const message =
      typeof body.message === "string"
        ? body.message
        : `Request failed with status ${response.status}`;
    throw new ApiError(response.status, code, message);
  }

  return parsed as T;
}

export const aresApi = {
  registerServer: (name: string) =>
    apiRequest<ServerRegistration>("/api/v1/servers", {
      method: "POST",
      body: { name },
    }),
  connectDemoServer: () =>
    apiRequest<Server>("/api/v1/demo/server", {
      method: "POST",
    }),
  listServers: () => apiRequest<Server[]>("/api/v1/servers"),
  startScan: (serverId: string) =>
    apiRequest<ScanAccepted>(`/api/v1/servers/${encodeURIComponent(serverId)}/scans`, {
      method: "POST",
      body: { checkTypes: [...CHECK_TYPES] },
    }),
  getScan: (scanId: string) =>
    apiRequest<Scan>(`/api/v1/scans/${encodeURIComponent(scanId)}`),
  getFinding: (findingId: string) =>
    apiRequest<Finding>(`/api/v1/findings/${encodeURIComponent(findingId)}`),
  startFix: (findingId: string, fixType: string = BLOCK_PORT_FIX) =>
    apiRequest<FixAccepted>(`/api/v1/findings/${encodeURIComponent(findingId)}/fixes`, {
      method: "POST",
      body: { fixType },
    }),
  getFix: (fixId: string) => apiRequest<Fix>(`/api/v1/fixes/${encodeURIComponent(fixId)}`),
  aiOverview: (serverId: string, scanId: string, forceRefresh = false) =>
    apiRequest<AiOverview>(
      `/api/v1/servers/${encodeURIComponent(serverId)}/ai/overview`,
      {
        method: "POST",
        body: { scanId, forceRefresh },
      },
    ),
  aiChat: (serverId: string, scanId: string, messages: AiMessage[]) =>
    apiRequest<AiChatResult>(
      `/api/v1/servers/${encodeURIComponent(serverId)}/ai/chat`,
      {
        method: "POST",
        body: { scanId, messages },
      },
    ),
};

export function isAccessLostError(error: unknown): boolean {
  if (!(error instanceof ApiError)) return false;
  return error.status === 401 || error.status === 403 || error.status === 404;
}

export function describeError(error: unknown): string {
  if (!(error instanceof ApiError)) {
    return "Something went wrong. Please try again.";
  }
  switch (error.code) {
    case "NOT_FOUND":
      return "This resource isn’t available — it may have expired, or this browser’s access was replaced.";
    case "INVALID_REQUEST":
      return error.message || "The request contains invalid values.";
    case "SERVER_OFFLINE":
      return (
        error.message ||
        "The server is offline or could not be verified in AWS Systems Manager."
      );
    case "JOB_IN_PROGRESS":
      return (
        error.message ||
        "Another scan or fix is already running for this server. Wait for it to finish, then try again."
      );
    case "SCAN_NOT_READY":
      return "AI explanations are available once the scan finishes.";
    case "AI_NOT_CONFIGURED":
      return "AI is not configured on the backend. Scan results, fixes and verification still work.";
    case "AI_PROVIDER_ERROR":
    case "AI_EMPTY_RESPONSE":
      return "The AI service is temporarily unavailable. Your scan results and fixes still work.";
    case "AI_RATE_LIMITED":
      return "AI request limit reached for this server. Try again later — scan results and fixes still work.";
    case "INTERNAL_ERROR":
      return "The backend hit an unexpected error. Please try again.";
    case "NETWORK_ERROR":
      return "Could not reach the ARES backend. Check that it is running (localhost:8081) and that the frontend proxy is up, then retry.";
    default:
      return error.message || "Something went wrong. Please try again.";
  }
}
