import type { Scan } from "@/lib/api";
import { shortId } from "@/lib/format";
import { isTerminalScanStatus, type ProofPhase } from "@/lib/proof";

export type ScanStageId =
  | "queued"
  | "checking"
  | "collecting"
  | "classifying"
  | "explaining"
  | "complete";

export type ScanStageState = "done" | "active" | "pending" | "failed";

export interface ScanStage {
  id: ScanStageId;
  label: string;
  state: ScanStageState;
  /** "backend" = derived from real scan/AI status. "ui" = animated progress indicator only. */
  source: "backend" | "ui";
  detail: string;
}

export interface ScanProgressInput {
  phase: ProofPhase;
  scan: Scan | null;
  overviewKind: "idle" | "loading" | "ready" | "error";
  findingsCount: number;
  verifying: boolean;
  /** Epoch ms of the running scan, when known. Null falls back to mount time. */
  startedAt: number | null;
}

export const SCAN_STAGE_LABELS: Record<ScanStageId, string> = {
  queued: "Queued",
  checking: "Checking server",
  collecting: "Collecting listeners",
  classifying: "Classifying risk",
  explaining: "Generating AI explanation",
  complete: "Complete",
};

/**
 * Honest stage derivation: backend statuses come from the scan and AI request,
 * intermediate stages are labelled as UI progress instead of pretending to be
 * backend signals.
 */
export function scanStages(input: ScanProgressInput): ScanStage[] {
  const { phase, scan, overviewKind, findingsCount, verifying } = input;
  const failed = phase === "scan-failed" || (scan !== null && scan.status === "failed");
  const terminal = scan !== null && isTerminalScanStatus(scan.status) && scan.status !== "failed";
  const running = scan !== null && !isTerminalScanStatus(scan.status);
  const scanLabel = scan ? `scan ${shortId(scan.scanId)}` : verifying ? "verification scan" : "scan";

  const queuedState: ScanStageState = failed && scan === null ? "failed" : scan === null ? "active" : scan.status === "queued" && !terminal ? "active" : "done";
  const checkingState: ScanStageState = failed ? "failed" : terminal ? "done" : running ? "active" : "pending";
  const collectingState: ScanStageState = failed ? "failed" : terminal && findingsCount > 0 ? "done" : terminal ? "done" : running ? "active" : "pending";
  const classifyingState: ScanStageState = failed ? "failed" : terminal ? "done" : running ? "pending" : "pending";
  const explainingState: ScanStageState =
    failed
      ? "pending"
      : !terminal
        ? "pending"
        : overviewKind === "ready"
          ? "done"
          : overviewKind === "loading"
            ? "active"
            : overviewKind === "error"
              ? "failed"
              : "pending";
  const completeState: ScanStageState = failed ? "failed" : terminal && phase !== "scanning" ? "done" : "pending";

  return [
    {
      id: "queued",
      label: SCAN_STAGE_LABELS.queued,
      state: queuedState,
      source: "backend",
      detail:
        scan === null
          ? verifying
            ? "Requesting a verification scan…"
            : "Requesting the scan from the backend…"
          : scan.status === "queued"
            ? `${scanLabel} accepted by the backend`
            : `${scanLabel} accepted by the backend`,
    },
    {
      id: "checking",
      label: SCAN_STAGE_LABELS.checking,
      state: checkingState,
      source: "ui",
      detail: failed
        ? "The check did not finish"
        : terminal
          ? "Backend reported the check finished"
          : running
            ? "Animated indicator — the backend reports no intermediate stage"
            : "Waits for the scan",
    },
    {
      id: "collecting",
      label: SCAN_STAGE_LABELS.collecting,
      state: collectingState,
      source: "ui",
      detail:
        terminal && findingsCount > 0
          ? `${findingsCount} ${findingsCount === 1 ? "listener" : "listeners"} reported by this scan`
          : terminal
            ? "The scan finished and reported no listeners"
            : running
              ? "Animated indicator — listeners arrive with the finished scan"
              : "Waits for the scan",
    },
    {
      id: "classifying",
      label: SCAN_STAGE_LABELS.classifying,
      state: classifyingState,
      source: "backend",
      detail: failed
        ? "Nothing was classified — the scan failed"
        : terminal
          ? `Deterministic rules classified ${findingsCount} ${findingsCount === 1 ? "finding" : "findings"}`
          : "Runs when the scan finishes",
    },
    {
      id: "explaining",
      label: SCAN_STAGE_LABELS.explaining,
      state: explainingState,
      source: "backend",
      detail: failed
        ? "Not requested — the scan failed"
        : !terminal
          ? "Requested automatically once the scan finishes"
          : overviewKind === "ready"
            ? "Backend returned the AI overview"
            : overviewKind === "loading"
              ? "AI overview request in flight"
              : overviewKind === "error"
                ? "AI unavailable — rule-based summary is shown instead"
                : "Not requested yet",
    },
    {
      id: "complete",
      label: SCAN_STAGE_LABELS.complete,
      state: completeState,
      source: "backend",
      detail: failed
        ? "The scan failed — nothing was verified"
        : terminal
          ? `${scanLabel} finished${scan?.finishedAt ? "" : ""}`
          : "Waits for the scan to finish",
    },
  ];
}