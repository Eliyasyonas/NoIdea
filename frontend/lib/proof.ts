import type { Fix, Scan, ScanStatus } from "@/lib/api";

export type ProofPhase =
  | "ready"
  | "scanning"
  | "scan-complete"
  | "reviewing-fix"
  | "fix-queued"
  | "fix-running"
  | "verifying"
  | "verified"
  | "verification-failed"
  | "fix-failed"
  | "scan-failed";

export type ReviewReturnPhase = "scan-complete" | "verified" | "verification-failed";

export interface ProofFlowState {
  phase: ProofPhase;
  scan: Scan | null;
  beforeScan: Scan | null;
  fix: Fix | null;
  targetFindingId: string | null;
  returnPhase: ReviewReturnPhase;
  drawerOpen: boolean;
  acknowledged: boolean;
  scanError: string | null;
  fixError: string | null;
  verifyError: string | null;
  scanStartedAt: number | null;
  fixStartedAt: number | null;
  verifyStartedAt: number | null;
}

export const INITIAL_PROOF_FLOW: ProofFlowState = {
  phase: "ready",
  scan: null,
  beforeScan: null,
  fix: null,
  targetFindingId: null,
  returnPhase: "scan-complete",
  drawerOpen: false,
  acknowledged: false,
  scanError: null,
  fixError: null,
  verifyError: null,
  scanStartedAt: null,
  fixStartedAt: null,
  verifyStartedAt: null,
};

export function isTerminalScanStatus(status: ScanStatus): boolean {
  return status === "completed" || status === "partial" || status === "failed";
}

export function isEngineBusy(phase: ProofPhase): boolean {
  return (
    phase === "scanning" ||
    phase === "fix-queued" ||
    phase === "fix-running" ||
    phase === "verifying"
  );
}

export function isDrawerBusyPhase(phase: ProofPhase): boolean {
  return (
    phase === "fix-queued" ||
    phase === "fix-running" ||
    phase === "verifying"
  );
}

export function isReviewReturnPhase(phase: ProofPhase): phase is ReviewReturnPhase {
  return phase === "scan-complete" || phase === "verified" || phase === "verification-failed";
}
