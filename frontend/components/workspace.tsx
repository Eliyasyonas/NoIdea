"use client";

import { useEffect, useRef, useState } from "react";
import {
  aresApi,
  BLOCK_PORT_FIX,
  describeError,
  isAccessLostError,
  type Finding,
  type Fix,
  type FixAccepted,
  type Scan,
  type ScanAccepted,
  type Server,
} from "@/lib/api";
import { buildChatPayload, MAX_AI_TOTAL_CHARS } from "@/lib/chat";
import { formatTimeOfDay, pluralize, shortId } from "@/lib/format";
import {
  INITIAL_PROOF_FLOW,
  isEngineBusy,
  isReviewReturnPhase,
  isTerminalScanStatus,
  type ProofFlowState,
  type ProofPhase,
} from "@/lib/proof";
import {
  buildVerificationComparison,
  canOfferFix,
  computeVerdict,
  displayServiceName,
  findGroupListeners,
  fixActionText,
  groupFindings,
  headlineFor,
  pickNextFixable,
  pickPriorityFinding,
  scanFindings,
  socketLabel,
  summarize,
  type FindingGroup,
  type VerificationComparison,
} from "@/lib/risk";
import { AlertBanner, cn, Spinner } from "@/components/ui";
import { AskAres, type ChatError, type ChatMessage } from "@/components/ask-ares";
import { type ActivityEntry } from "@/components/activity-log";
import { ActivityView } from "@/components/activity-view";
import { type AiReviewState } from "@/components/ai-review";
import { CommandBar } from "@/components/command-bar";
import { ConsoleNav } from "@/components/console-nav";
import { type FindingsFilter } from "@/components/findings-table";
import { FixDetailView } from "@/components/fix-detail";
import { bucketOf, FixesView } from "@/components/fixes-view";
import { ProofTimeline, type ProofStep } from "@/components/proof-timeline";
import { type PartialFailure } from "@/components/risk-hero";
import { ResultView } from "@/components/result-view";
import { type CoreState } from "@/components/server-core";
import { ServerView } from "@/components/server-view";
import {
  navigate,
  parseRoute,
  recallLastScan,
  recallLastServer,
  rememberLastScan,
  rememberLastServer,
  routeHash,
  SERVER_ROUTE,
  useRoute,
  type Route,
  type ViewName,
} from "@/lib/router";

interface WorkspaceProps {
  server: Server;
  servers: Server[];
  serverListError: string | null;
  refreshingServers: boolean;
  registerOpen: boolean;
  activity: ActivityEntry[];
  onSelectServer: (serverId: string) => void;
  onRefreshServers: () => void;
  onOpenRegister: () => void;
  onAccessLost: (reason: string) => void;
  onActivity: (entry: Omit<ActivityEntry, "id" | "at">) => void;
}

type ScanPollResult =
  | { kind: "done"; scan: Scan }
  | { kind: "failed"; message: string }
  | { kind: "aborted" };

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => {
    window.setTimeout(resolve, ms);
  });
}

function prefersReducedMotion(): boolean {
  return (
    typeof window !== "undefined" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

function scanFailureMessage(scan: Scan): string {
  const withMessage = scan.checkResults.find(
    (result) => result.status === "failed" && result.errorMessage?.trim(),
  );
  if (withMessage?.errorMessage) return withMessage.errorMessage.trim();
  const failed = scan.checkResults.find((result) => result.status === "failed");
  if (failed) {
    return `The check ${failed.checkType} did not complete. Nothing was changed on the server.`;
  }
  return "The fixed Checker did not return a usable result. Nothing was changed on the server.";
}

function whyQuestion(finding: Finding): string {
  return `Explain ${displayServiceName(finding.serviceName)} on ${socketLabel(finding)}: why does the scan classify it this way?`;
}

function offlineReason(server: Server): string | null {
  if (server.status === "pending") {
    return "This server is pending — its agent has not connected yet. Run the activation command on the server, then refresh server status.";
  }
  if (server.status === "offline") {
    return "This server is offline in AWS Systems Manager. Confirm the agent is running on the server, then refresh server status.";
  }
  return null;
}

const SMALL_BUTTON =
  "inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg border border-white/15 bg-white/[0.04] px-3 py-1.5 text-[12.5px] font-medium text-slate-100 transition-colors hover:border-white/25 disabled:cursor-not-allowed disabled:opacity-50";

export function Workspace({
  server,
  servers,
  serverListError,
  refreshingServers,
  registerOpen,
  activity,
  onSelectServer,
  onRefreshServers,
  onOpenRegister,
  onAccessLost,
  onActivity,
}: WorkspaceProps) {
  // ---- flow (mirrored in a ref so async polling loops never read stale state) ----
  const [flow, setFlow] = useState<ProofFlowState>(INITIAL_PROOF_FLOW);
  const flowRef = useRef<ProofFlowState>(INITIAL_PROOF_FLOW);
  const applyFlow = (next: ProofFlowState) => {
    flowRef.current = next;
    setFlow(next);
  };

  // ---- AI overview ----
  const [overview, setOverview] = useState<AiReviewState>({ kind: "idle" });
  const overviewTokenRef = useRef(0);

  // ---- chat ----
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const messagesRef = useRef<ChatMessage[]>([]);
  const [chatInput, setChatInput] = useState("");
  const [chatSending, setChatSending] = useState(false);
  const chatSendingRef = useRef(false);
  const [pendingPrompt, setPendingPrompt] = useState<string | null>(null);
  const [chatError, setChatError] = useState<ChatError | null>(null);
  const [focusSignal, setFocusSignal] = useState(0);
  const [askOpen, setAskOpen] = useState(false);
  const chatTokenRef = useRef(0);
  const nextChatIdRef = useRef(0);

  // ---- findings view ----
  const [filter, setFilter] = useState<FindingsFilter>("all");
  const [expandedKey, setExpandedKey] = useState<string | null>(null);

  // ---- fix / verification bookkeeping ----
  const [reviewFindingId, setReviewFindingId] = useState<string | null>(null);
  const [verificationTargetId, setVerificationTargetId] = useState<string | null>(null);
  const [announcement, setAnnouncement] = useState("");

  // ---- lifecycle + concurrency guards ----
  const aliveRef = useRef(true);
  const flowTokenRef = useRef(0);
  const scanIdRef = useRef<string | null>(null);
  const approveInFlightRef = useRef(false);
  const recoveryGenerationRef = useRef(0);

  // ---- routing ----
  const route = useRoute();
  const routeRef = useRef<Route>(route);
  routeRef.current = route;
  const navStackRef = useRef<Route[]>([]);
  const [navDepth, setNavDepth] = useState(0);

  const go = (next: Route) => {
    const current = routeRef.current;
    if (routeHash(current) === routeHash(next)) return;
    if (current.view !== "fix" || next.view === "fix") {
      navStackRef.current = [...navStackRef.current.slice(-11), current];
    }
    setNavDepth(navStackRef.current.length);
    navigate(next);
  };

  const goBack = () => {
    const stack = navStackRef.current;
    const previous = stack.length > 0 ? stack[stack.length - 1] : null;
    if (!previous) {
      const current = routeRef.current;
      navigate(
        current.view === "fix"
          ? { view: "fixes", findingId: null }
          : { view: "server", findingId: null },
      );
      return;
    }
    navStackRef.current = stack.slice(0, -1);
    setNavDepth(navStackRef.current.length);
    navigate(previous);
  };

  const announce = (message: string) => setAnnouncement(message);
  const log = onActivity;

  const nextChatId = () => {
    nextChatIdRef.current += 1;
    return `chat-${nextChatIdRef.current}`;
  };

  const resetChat = () => {
    chatTokenRef.current += 1;
    chatSendingRef.current = false;
    messagesRef.current = [];
    setMessages([]);
    setChatSending(false);
    setPendingPrompt(null);
    setChatError(null);
    setChatInput("");
  };

  const clearChat = () => {
    chatTokenRef.current += 1;
    chatSendingRef.current = false;
    messagesRef.current = [];
    setMessages([]);
    setChatSending(false);
    setPendingPrompt(null);
    setChatError(null);
  };

  // ---- AI overview ----
  const requestOverview = async (targetScan: Scan, force: boolean) => {
    if (targetScan.status === "failed") {
      overviewTokenRef.current += 1;
      setOverview({ kind: "idle" });
      return;
    }
    const token = overviewTokenRef.current + 1;
    overviewTokenRef.current = token;
    setOverview({ kind: "loading", scanId: targetScan.scanId });
    try {
      const data = await aresApi.aiOverview(server.serverId, targetScan.scanId, force);
      if (!aliveRef.current || overviewTokenRef.current !== token) return;
      if (scanIdRef.current !== targetScan.scanId) return;
      if (data.scanId !== targetScan.scanId) {
        setOverview({
          kind: "error",
          scanId: targetScan.scanId,
          message: "The AI overview came back for a different scan and was discarded.",
        });
        return;
      }
      setOverview({ kind: "ready", scanId: targetScan.scanId, data });
      const provider = data.source === "gemini" ? "Gemini" : "Fallback";
      log({
        actor: "AI",
        target: server.name,
        text: `${provider} review ${data.cached ? "served from cache" : "generated"} for scan ${shortId(targetScan.scanId)}.`,
        tone: data.source === "gemini" ? "info" : "warning",
      });
    } catch (error) {
      if (!aliveRef.current || overviewTokenRef.current !== token) return;
      const message = describeError(error);
      setOverview({ kind: "error", scanId: targetScan.scanId, message });
      log({
        actor: "AI",
        target: server.name,
        text: `AI review unavailable for scan ${shortId(targetScan.scanId)}: ${message}`,
        tone: "warning",
      });
    }
  };

  // ---- scanning ----
  const pollScan = async (
    scanId: string,
    token: number,
    initialDelay: number,
  ): Promise<ScanPollResult> => {
    let delay = initialDelay;
    let failures = 0;
    for (;;) {
      await sleep(delay);
      if (!aliveRef.current || flowTokenRef.current !== token) return { kind: "aborted" };
      let scan: Scan;
      try {
        scan = await aresApi.getScan(scanId);
      } catch (error) {
        if (!aliveRef.current || flowTokenRef.current !== token) return { kind: "aborted" };
        if (isAccessLostError(error)) {
          onAccessLost(
            "This browser’s access to the server is no longer valid. Reconnect to continue.",
          );
          return { kind: "aborted" };
        }
        failures += 1;
        if (failures >= 3) {
          return {
            kind: "failed",
            message: `Lost contact with the backend while checking scan ${shortId(scanId)}: ${describeError(error)}`,
          };
        }
        delay = Math.min(4000, Math.round(delay * 1.3));
        continue;
      }
      if (!aliveRef.current || flowTokenRef.current !== token) return { kind: "aborted" };
      failures = 0;
      if (scan.scanId !== scanId || scan.serverId !== server.serverId) {
        delay = Math.min(4000, Math.round(delay * 1.3));
        continue;
      }
      applyFlow({ ...flowRef.current, scan });
      if (isTerminalScanStatus(scan.status)) return { kind: "done", scan };
      delay = Math.min(4000, Math.round(delay * 1.35));
    }
  };

  const finishFreshScan = (scan: Scan) => {
    if (scan.status === "failed") {
      const message = scanFailureMessage(scan);
      applyFlow({
        ...INITIAL_PROOF_FLOW,
        phase: "scan-failed",
        scan,
        scanError: message,
      });
      scanIdRef.current = null;
      rememberLastScan(null);
      log({
        actor: "Checker",
        target: server.name,
        text: `Scan ${shortId(scan.scanId)} failed: ${message}`,
        tone: "error",
      });
      announce(`Scan failed. ${message}`);
      return;
    }
    const findings = scanFindings(scan);
    const list = summarize(findings);
    applyFlow({
      ...INITIAL_PROOF_FLOW,
      phase: "scan-complete",
      scan,
      returnPhase: "scan-complete",
    });
    scanIdRef.current = scan.scanId;
    rememberLastScan(scan.scanId);
    setVerificationTargetId(null);
    setReviewFindingId(null);
    setFilter("all");
    setExpandedKey(null);
    resetChat();
    const verdict = computeVerdict(findings);
    const priority = pickPriorityFinding(findings);
    const headline = headlineFor(scan, findings, verdict, priority);
    const detail =
      scan.status === "partial"
        ? `Scan ${shortId(scan.scanId)} finished partially — ${pluralize(findings.length, "finding")}, ${pluralize(list.publicListeners, "public listener")}.`
        : `Scan ${shortId(scan.scanId)} finished — ${pluralize(findings.length, "finding")}, ${pluralize(list.publicListeners, "public listener")}, ${list.criticalHighUnblocked} critical/high unblocked.`;
    log({
      actor: "Checker",
      target: server.name,
      text: detail,
      tone: scan.status === "partial" ? "warning" : "success",
    });
    announce(`Scan finished. ${headline}`);
    void requestOverview(scan, false);
  };

  const runFreshScan = async () => {
    if (
      isEngineBusy(flowRef.current.phase) ||
      flowRef.current.phase === "reviewing-fix" ||
      flowRef.current.drawerOpen
    ) {
      return;
    }
    const token = flowTokenRef.current + 1;
    flowTokenRef.current = token;
    overviewTokenRef.current += 1;
    scanIdRef.current = null;
    setOverview({ kind: "idle" });
    setReviewFindingId(null);
    setVerificationTargetId(null);
    setFilter("all");
    setExpandedKey(null);
    resetChat();

    const startedAt = Date.now();
    applyFlow({ ...INITIAL_PROOF_FLOW, phase: "scanning", scanStartedAt: startedAt });
    announce(`Starting a security scan on ${server.name}.`);
    log({
      actor: "You",
      target: server.name,
      text: "Requested a security scan with the fixed Checker (network.important-services).",
      tone: "info",
    });

    let accepted: ScanAccepted;
    try {
      accepted = await aresApi.startScan(server.serverId);
    } catch (error) {
      if (!aliveRef.current || flowTokenRef.current !== token) return;
      if (isAccessLostError(error)) {
        onAccessLost(
          "This browser’s access to the server is no longer valid. Reconnect to continue.",
        );
        return;
      }
      const message = describeError(error);
      applyFlow({ ...INITIAL_PROOF_FLOW, phase: "scan-failed", scanError: message });
      rememberLastScan(null);
      log({
        actor: "ARES",
        target: server.name,
        text: `Could not start the scan: ${message}`,
        tone: "error",
      });
      announce(`The scan could not start. ${message}`);
      return;
    }
    if (!aliveRef.current || flowTokenRef.current !== token) return;
    const scanId = accepted.scanId;
    const placeholder: Scan = {
      scanId,
      serverId: server.serverId,
      status: "queued",
      startedAt: new Date(startedAt).toISOString(),
      finishedAt: null,
      checkResults: [],
    };
    applyFlow({ ...flowRef.current, phase: "scanning", scan: placeholder, scanError: null });

    const polled = await pollScan(scanId, token, 900);
    if (!aliveRef.current || flowTokenRef.current !== token) return;
    if (polled.kind === "aborted") return;
    if (polled.kind === "failed") {
      applyFlow({
        ...INITIAL_PROOF_FLOW,
        phase: "scan-failed",
        scan: flowRef.current.scan,
        scanError: polled.message,
      });
      scanIdRef.current = null;
      rememberLastScan(null);
      log({
        actor: "Checker",
        target: server.name,
        text: polled.message,
        tone: "error",
      });
      announce(`The scan failed. ${polled.message}`);
      return;
    }
    finishFreshScan(polled.scan);
  };

  const runScanAndShowResult = () => {
    if (routeRef.current.view !== "result") {
      go({ view: "result", findingId: null });
    }
    void runFreshScan();
  };

  // ---- fix + verification ----
  const finishVerificationScan = (
    beforeScan: Scan,
    scan: Scan,
    fix: Fix,
    targetFindingId: string,
  ) => {
    const comparison = buildVerificationComparison(beforeScan, scan, targetFindingId);
    const verified = comparison?.verified === true;
    const targetLabel = comparison
      ? `${comparison.serviceLabel} ${comparison.port}/${comparison.protocol}`
      : "the approved port";
    const reason =
      comparison?.reason ?? "The verification scan did not confirm the firewall block.";
    setVerificationTargetId(targetFindingId);
    applyFlow({
      ...flowRef.current,
      phase: verified ? "verified" : "verification-failed",
      scan,
      beforeScan,
      fix,
      targetFindingId,
      verifyStartedAt: null,
      verifyError: verified ? null : reason,
      scanError: null,
      scanStartedAt: null,
    });
    scanIdRef.current = scan.status === "failed" ? null : scan.scanId;
    rememberLastScan(scan.status === "failed" ? null : scan.scanId);
    setFilter("all");
    setExpandedKey(null);
    resetChat();
    if (verified) {
      log({
        actor: "Checker",
        target: server.name,
        text: `Verification scan ${shortId(scan.scanId)} confirmed ${targetLabel} is now Blocked by firewall. Verified by rescan.`,
        tone: "success",
      });
      announce(`Verified by rescan. ${targetLabel} is now Blocked by firewall.`);
    } else {
      log({
        actor: "Checker",
        target: server.name,
        text: `Verification scan ${shortId(scan.scanId)} did not confirm the block on ${targetLabel}: ${reason}`,
        tone: "warning",
      });
      announce(`Verification not confirmed. ${reason}`);
    }
    if (scan.status !== "failed") void requestOverview(scan, false);
  };

  const startVerificationScan = async (
    beforeScan: Scan,
    fix: Fix,
    targetFindingId: string,
  ) => {
    const token = flowTokenRef.current + 1;
    flowTokenRef.current = token;
    const startedAt = Date.now();
    applyFlow({
      ...flowRef.current,
      phase: "verifying",
      scan: null,
      beforeScan,
      fix,
      targetFindingId,
      verifyStartedAt: startedAt,
      verifyError: null,
      scanError: null,
      scanStartedAt: null,
    });
    announce("Fix reported completed. Running a fresh verification scan.");
    log({
      actor: "ARES",
      target: server.name,
      text: "Started a fresh verification scan to confirm the firewall block. A fix response alone is not proof.",
      tone: "info",
    });

    let accepted: ScanAccepted;
    try {
      accepted = await aresApi.startScan(server.serverId);
    } catch (error) {
      if (!aliveRef.current || flowTokenRef.current !== token) return;
      if (isAccessLostError(error)) {
        onAccessLost(
          "This browser’s access to the server is no longer valid. Reconnect to continue.",
        );
        return;
      }
      const message = `The verification scan could not be started: ${describeError(error)}`;
      applyFlow({
        ...flowRef.current,
        phase: "verification-failed",
        scan: null,
        verifyStartedAt: null,
        verifyError: message,
        scanError: message,
      });
      log({
        actor: "Checker",
        target: server.name,
        text: message,
        tone: "warning",
      });
      announce(`Verification not confirmed. ${message}`);
      return;
    }
    if (!aliveRef.current || flowTokenRef.current !== token) return;
    const scanId = accepted.scanId;
    const placeholder: Scan = {
      scanId,
      serverId: server.serverId,
      status: "queued",
      startedAt: new Date(startedAt).toISOString(),
      finishedAt: null,
      checkResults: [],
    };
    applyFlow({ ...flowRef.current, phase: "verifying", scan: placeholder });

    const polled = await pollScan(scanId, token, 1000);
    if (!aliveRef.current || flowTokenRef.current !== token) return;
    if (polled.kind === "aborted") return;
    if (polled.kind === "failed") {
      applyFlow({
        ...flowRef.current,
        phase: "verification-failed",
        verifyStartedAt: null,
        verifyError: polled.message,
        scanError: polled.message,
      });
      log({
        actor: "Checker",
        target: server.name,
        text: `Verification scan did not complete: ${polled.message}`,
        tone: "warning",
      });
      announce("The verification scan did not complete, so the block is not confirmed.");
      return;
    }
    finishVerificationScan(beforeScan, polled.scan, fix, targetFindingId);
  };

  const openReview = (finding: Finding) => {
    const f = flowRef.current;
    if (!isReviewReturnPhase(f.phase) || isEngineBusy(f.phase) || f.drawerOpen) return;
    if (!canOfferFix(finding)) return;
    setReviewFindingId(finding.findingId);
    applyFlow({
      ...f,
      phase: "reviewing-fix",
      returnPhase: f.phase,
      drawerOpen: true,
      acknowledged: false,
      fixError: null,
      verifyError: null,
    });
    go({ view: "fix", findingId: finding.findingId });
  };

  const cancelReview = () => {
    const f = flowRef.current;
    if (f.phase !== "reviewing-fix") return;
    setReviewFindingId(null);
    applyFlow({
      ...f,
      phase: f.returnPhase,
      drawerOpen: false,
      acknowledged: false,
      fixError: null,
    });
  };

  const leaveFixDetail = () => {
    cancelReview();
    goBack();
  };

  const closeDrawer = () => {
    const f = flowRef.current;
    if (f.phase === "reviewing-fix") {
      leaveFixDetail();
      return;
    }
    if (f.phase === "fix-failed") {
      setReviewFindingId(null);
      applyFlow({
        ...f,
        phase: f.returnPhase,
        drawerOpen: false,
        fix: null,
        fixError: null,
        fixStartedAt: null,
        acknowledged: false,
      });
      go({ view: "result", findingId: null });
      return;
    }
    if (f.phase === "verified" || f.phase === "verification-failed") {
      applyFlow({ ...f, drawerOpen: false });
      go({ view: "result", findingId: null });
    }
  };

  const retryFix = () => {
    const f = flowRef.current;
    if (f.phase !== "fix-failed" || !f.targetFindingId) return;
    setReviewFindingId(f.targetFindingId);
    applyFlow({
      ...f,
      phase: "reviewing-fix",
      drawerOpen: true,
      acknowledged: false,
      fixError: null,
      verifyError: null,
      fix: null,
      fixStartedAt: null,
    });
  };

  const retryVerification = () => {
    const f = flowRef.current;
    if (f.phase !== "verification-failed" || !f.beforeScan || !f.fix) return;
    const targetId = verificationTargetId ?? f.targetFindingId;
    if (!targetId) return;
    void startVerificationScan(f.beforeScan, f.fix, targetId);
  };

  const approveFix = async () => {
    if (approveInFlightRef.current) return;
    const f = flowRef.current;
    if (f.phase !== "reviewing-fix" || !f.acknowledged) return;
    const currentScan = f.scan;
    if (!currentScan || !isTerminalScanStatus(currentScan.status) || currentScan.status === "failed") {
      return;
    }
    const finding = scanFindings(currentScan).find((item) => item.findingId === reviewFindingId);
    if (!finding || !canOfferFix(finding)) return;

    approveInFlightRef.current = true;
    const token = flowTokenRef.current + 1;
    flowTokenRef.current = token;
    const startedAt = Date.now();
    applyFlow({
      ...f,
      phase: "fix-queued",
      fix: null,
      fixError: null,
      verifyError: null,
      fixStartedAt: startedAt,
      scanError: null,
      targetFindingId: finding.findingId,
    });
    announce(`Fix approved. Sending ${fixActionText(finding)} to ${server.name}.`);
    log({
      actor: "You",
      target: server.name,
      text: `Approved ${fixActionText(finding)} on ${server.name} using fixed Checker Checker-Fix-BlockPort (finding ${shortId(finding.findingId)}).`,
      tone: "info",
    });

    let accepted: FixAccepted;
    try {
      accepted = await aresApi.startFix(finding.findingId, BLOCK_PORT_FIX);
    } catch (error) {
      approveInFlightRef.current = false;
      if (!aliveRef.current || flowTokenRef.current !== token) return;
      if (isAccessLostError(error)) {
        onAccessLost(
          "This browser’s access to the server is no longer valid. Reconnect to continue.",
        );
        return;
      }
      const message = describeError(error);
      applyFlow({
        ...flowRef.current,
        phase: "reviewing-fix",
        fixError: message,
        fixStartedAt: null,
      });
      log({
        actor: "ARES",
        target: server.name,
        text: `The fix could not be started: ${message}`,
        tone: "error",
      });
      announce(`The fix could not be started. ${message}`);
      return;
    }
    approveInFlightRef.current = false;
    if (!aliveRef.current || flowTokenRef.current !== token) return;

    const fixId = accepted.fixId;
    const placeholderFix: Fix = {
      fixId,
      findingId: finding.findingId,
      fixType: BLOCK_PORT_FIX,
      status: "queued",
      errorMessage: null,
    };
    applyFlow({ ...flowRef.current, phase: "fix-queued", fix: placeholderFix, fixStartedAt: startedAt });

    const beforeScan = currentScan;
    const targetFindingId = finding.findingId;
    let delay = 800;
    let failures = 0;

    for (;;) {
      await sleep(delay);
      if (!aliveRef.current || flowTokenRef.current !== token) return;
      let fix: Fix;
      try {
        fix = await aresApi.getFix(fixId);
      } catch (error) {
        if (!aliveRef.current || flowTokenRef.current !== token) return;
        if (isAccessLostError(error)) {
          onAccessLost(
            "This browser’s access to the server is no longer valid. Reconnect to continue.",
          );
          return;
        }
        failures += 1;
        if (failures >= 3) {
          const message = `Lost contact with the backend while waiting for fix ${shortId(fixId)}: ${describeError(error)}`;
          applyFlow({
            ...flowRef.current,
            phase: "fix-failed",
            fixError: message,
            fixStartedAt: null,
          });
          log({ actor: "ARES", target: server.name, text: message, tone: "error" });
          announce("Lost contact while waiting for the fix. Nothing is claimed as fixed.");
          return;
        }
        delay = Math.min(3000, Math.round(delay * 1.3));
        continue;
      }
      if (!aliveRef.current || flowTokenRef.current !== token) return;
      failures = 0;
      if (fix.fixId !== fixId) {
        delay = Math.min(3000, Math.round(delay * 1.3));
        continue;
      }
      if (fix.status === "failed") {
        applyFlow({
          ...flowRef.current,
          phase: "fix-failed",
          fix,
          fixError: fix.errorMessage ?? null,
          fixStartedAt: null,
        });
        log({
          actor: "Checker",
          target: server.name,
          text: `Fix ${shortId(fixId)} failed${fix.errorMessage ? `: ${fix.errorMessage}` : "."}`,
          tone: "error",
        });
        announce("The fix did not complete. Nothing is claimed as fixed.");
        return;
      }
      if (fix.status === "completed") {
        applyFlow({ ...flowRef.current, fix });
        log({
          actor: "Checker",
          target: server.name,
          text: `Fix ${shortId(fixId)} reported completed. Starting a fresh verification scan — a fix response alone is not proof.`,
          tone: "success",
        });
        await startVerificationScan(beforeScan, fix, targetFindingId);
        return;
      }
      const nextPhase: ProofPhase = fix.status === "running" ? "fix-running" : "fix-queued";
      applyFlow({ ...flowRef.current, fix, phase: nextPhase });
      delay = Math.min(3000, Math.round(delay * 1.3));
    }
  };

  // ---- chat ----
  const sendChat = async (prompt?: string) => {
    const scanNow = scanIdRef.current;
    if (!scanNow || chatSendingRef.current) return;
    const text = (prompt ?? chatInput).trim();
    if (!text) return;
    if (text.length > MAX_AI_TOTAL_CHARS) {
      setChatError({
        message: `That question is too long (${text.length.toLocaleString()} characters). Keep a single message under ${MAX_AI_TOTAL_CHARS.toLocaleString()} characters.`,
        prompt: text,
      });
      return;
    }
    const history = messagesRef.current.map((message) => ({
      role: message.role,
      content: message.content,
    }));
    const payload = buildChatPayload([...history, { role: "USER" as const, content: text }]);
    if (!payload.ok) {
      setChatError({ message: payload.error, prompt: text });
      return;
    }
    const token = chatTokenRef.current + 1;
    chatTokenRef.current = token;
    chatSendingRef.current = true;
    setChatSending(true);
    setChatError(null);
    setPendingPrompt(text);
    try {
      const result = await aresApi.aiChat(server.serverId, scanNow, payload.messages);
      if (!aliveRef.current || chatTokenRef.current !== token) return;
      if (scanIdRef.current !== scanNow) return;
      if (result.scanId !== scanNow) {
        setPendingPrompt(null);
        setChatError({
          message: "The AI answered for a different scan, so the answer was discarded. Please ask again.",
          prompt: text,
        });
        return;
      }
      const userMessage: ChatMessage = { id: nextChatId(), role: "USER", content: text };
      const assistantMessage: ChatMessage = {
        id: nextChatId(),
        role: "ASSISTANT",
        content: result.content,
        referencedFindingIds: result.referencedFindingIds,
      };
      const nextMessages = [...messagesRef.current, userMessage, assistantMessage];
      messagesRef.current = nextMessages;
      setMessages(nextMessages);
      setChatInput("");
      setPendingPrompt(null);
      log({
        actor: "AI",
        target: server.name,
        text: `Answered a question about scan ${shortId(scanNow)} referencing ${pluralize(result.referencedFindingIds.length, "finding")}.`,
        tone: "info",
      });
    } catch (error) {
      if (!aliveRef.current || chatTokenRef.current !== token) return;
      setPendingPrompt(null);
      setChatError({ message: describeError(error), prompt: text });
      setChatInput(text);
    } finally {
      if (aliveRef.current && chatTokenRef.current === token) {
        chatSendingRef.current = false;
        setChatSending(false);
      }
    }
  };

  const retryChat = () => {
    const prompt = chatError?.prompt;
    if (!prompt) return;
    setChatError(null);
    void sendChat(prompt);
  };

  // ---- UI helpers ----
  const askAres = (prompt?: string) => {
    if (prompt) setChatInput(prompt);
    setFocusSignal((value) => value + 1);
    if (
      typeof window !== "undefined" &&
      !window.matchMedia("(min-width: 1024px)").matches
    ) {
      setAskOpen(true);
    }
  };

  // ---- derived view data ----
  const phase = flow.phase;
  const scan = flow.scan;
  const busy = isEngineBusy(phase);
  const configuredOfflineReason = offlineReason(server);
  const canRunScan =
    server.status === "online" && !busy && phase !== "reviewing-fix" && !flow.drawerOpen;
  const runDisabledReason = configuredOfflineReason
    ? configuredOfflineReason
    : phase === "reviewing-fix" || flow.drawerOpen
      ? "Finish or close the fix approval panel first."
      : phase === "scanning"
        ? "A scan is already running."
        : phase === "fix-queued" || phase === "fix-running"
          ? "A fix is in progress on this server."
          : phase === "verifying"
            ? "A verification scan is running."
            : null;

  const terminalScan =
    scan && isTerminalScanStatus(scan.status) && scan.status !== "failed" ? scan : null;
  const scanning = phase === "scanning" || phase === "verifying";
  const findings = terminalScan ? scanFindings(terminalScan) : [];
  const verdict = terminalScan ? computeVerdict(findings) : null;
  const summary = summarize(findings);
  const priority = terminalScan ? pickPriorityFinding(findings) : null;
  const fixTarget = terminalScan ? pickNextFixable(findings) : null;
  const groups = groupFindings(findings);
  const headline =
    terminalScan && verdict ? headlineFor(terminalScan, findings, verdict, priority) : "";
  const partialFailures: PartialFailure[] = terminalScan
    ? terminalScan.checkResults
        .filter((result) => result.status === "failed")
        .map((result) => ({ checkType: result.checkType, message: result.errorMessage }))
    : [];

  const priorityGroup: FindingGroup | null = priority
    ? groups.find((group) =>
        group.findings.some((finding) => finding.findingId === priority.findingId),
      ) ?? null
    : null;

  const lookupFinding = (id: string | null): Finding | null => {
    if (!id) return null;
    const sources = [flow.beforeScan, terminalScan, scan];
    for (const source of sources) {
      const match = scanFindings(source).find((finding) => finding.findingId === id);
      if (match) return match;
    }
    return null;
  };

  const drawerFinding =
    phase === "reviewing-fix"
      ? terminalScan
        ? scanFindings(terminalScan).find((finding) => finding.findingId === reviewFindingId) ??
          null
        : null
      : lookupFinding(flow.targetFindingId);

  const drawerGroupListeners = findGroupListeners(
    phase === "reviewing-fix" ? terminalScan : (flow.beforeScan ?? terminalScan ?? scan),
    drawerFinding,
  );

  const comparison: VerificationComparison | null =
    (phase === "verified" || phase === "verification-failed") &&
    flow.beforeScan &&
    terminalScan
      ? buildVerificationComparison(flow.beforeScan, terminalScan, verificationTargetId)
      : null;

  const verifyScanId = phase === "verifying" ? (scan?.scanId ?? null) : null;

  const tone = scanning
    ? phase === "verifying"
      ? "fixing"
      : "scanning"
    : phase === "fix-queued" || phase === "fix-running"
      ? "fixing"
      : phase === "verified"
        ? "protected"
        : phase === "ready" || phase === "scan-failed"
          ? "idle"
          : verdict
            ? verdict.level
            : "idle";

  const overviewIsForCurrentScan =
    terminalScan !== null &&
    ((overview.kind === "ready" && overview.scanId === terminalScan.scanId) ||
      (overview.kind === "loading" && overview.scanId === terminalScan.scanId) ||
      (overview.kind === "error" && overview.scanId === terminalScan.scanId));

  const retryOverview = () => {
    if (!terminalScan || scanning) return;
    void requestOverview(terminalScan, true);
  };

  const inspectFinding = (findingId: string) => {
    const group = groups.find((item) =>
      item.findings.some((finding) => finding.findingId === findingId),
    );
    if (!group) return;
    setAskOpen(false);
    setFilter("all");
    setExpandedKey(group.key);
    window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => {
        const node = document.querySelector(
          `[data-finding-group="${CSS.escape(group.key)}"]`,
        );
        node?.scrollIntoView({
          behavior: prefersReducedMotion() ? "auto" : "smooth",
          block: "center",
        });
      });
    });
  };

  const viewProof = () => {
    applyFlow({ ...flowRef.current, drawerOpen: false });
    go({ view: "result", findingId: null });
    window.setTimeout(() => {
      const node = document.getElementById("verification");
      node?.scrollIntoView({
        behavior: prefersReducedMotion() ? "auto" : "smooth",
        block: "start",
      });
    }, 120);
  };

  const askRemains = () => {
    const current = flowRef.current;
    if (current.drawerOpen && current.phase !== "reviewing-fix" && current.phase !== "fix-queued" && current.phase !== "fix-running" && current.phase !== "verifying") {
      applyFlow({ ...current, drawerOpen: false });
    }
    const prompt =
      comparison && current.phase === "verified"
        ? `The verification scan confirmed ${comparison.serviceLabel} ${comparison.port}/${comparison.protocol} is blocked by firewall. What remains to fix on ${server.name}?`
        : `What remains to fix on ${server.name}?`;
    askAres(prompt);
  };

  // ---- proof timeline ----
  const targetStepDetail =
    drawerFinding !== null ? fixActionText(drawerFinding) : undefined;

  const steps: ProofStep[] = [
    {
      id: "connected",
      label: "Connected",
      state:
        server.status === "online"
          ? "done"
          : server.status === "pending"
            ? "active"
            : "failed",
      detail:
        server.status === "online"
          ? "Agent online via SSM"
          : server.status === "pending"
            ? "Waiting for the agent"
            : "Agent offline",
      actionLabel: server.status === "offline" ? "Refresh status" : undefined,
      onAction: server.status === "offline" ? onRefreshServers : undefined,
    },
    {
      id: "scanned",
      label: "Scanned",
      state:
        phase === "scan-failed"
          ? "failed"
          : phase === "scanning"
            ? "active"
            : terminalScan
              ? "done"
              : "pending",
      detail:
        phase === "scanning"
          ? "Fixed Checker running"
          : phase === "scan-failed"
            ? "Scan failed"
            : terminalScan
              ? `scan ${shortId(terminalScan.scanId)} · ${pluralize(findings.length, "finding")}`
              : "Not started",
      time:
        terminalScan?.finishedAt ? formatTimeOfDay(terminalScan.finishedAt) : undefined,
      actionLabel: phase === "scan-failed" ? "Retry scan" : undefined,
      onAction: phase === "scan-failed" ? () => void runFreshScan() : undefined,
    },
    {
      id: "explained",
      label: "Explained",
      state:
        terminalScan && overviewIsForCurrentScan
          ? overview.kind === "ready"
            ? "done"
            : overview.kind === "loading"
              ? "active"
              : "failed"
          : "pending",
      detail:
        terminalScan && overviewIsForCurrentScan
          ? overview.kind === "ready"
            ? `${overview.data.source === "gemini" ? "Gemini" : "Fallback"} review${overview.data.cached ? " · cached" : ""}`
            : overview.kind === "loading"
              ? "AI reviewing the scan"
              : "AI unavailable — rule summary shown"
          : scanning
            ? "Waits for the scan"
            : "Not requested",
      time:
        terminalScan && overview.kind === "ready" && overviewIsForCurrentScan
          ? formatTimeOfDay(overview.data.generatedAt)
          : undefined,
      actionLabel:
        terminalScan && overview.kind === "error" && overviewIsForCurrentScan
          ? "Retry AI"
          : undefined,
      onAction:
        terminalScan && overview.kind === "error" && overviewIsForCurrentScan
          ? retryOverview
          : undefined,
    },
    {
      id: "approved",
      label: "Approved",
      state:
        phase === "reviewing-fix"
          ? "active"
          : phase === "fix-queued" ||
              phase === "fix-running" ||
              phase === "verifying" ||
              phase === "verified" ||
              phase === "verification-failed" ||
              phase === "fix-failed"
            ? "done"
            : "pending",
      detail:
        phase === "reviewing-fix"
          ? "Awaiting your approval"
          : targetStepDetail
            ? `You approved ${targetStepDetail}`
            : "Needs your approval",
    },
    {
      id: "fixed",
      label: "Fixed",
      state:
        phase === "fix-failed"
          ? "failed"
          : phase === "fix-queued" || phase === "fix-running"
            ? "active"
            : phase === "verifying" ||
                phase === "verified" ||
                phase === "verification-failed"
              ? "done"
              : "pending",
      detail:
        phase === "fix-queued"
          ? "Queued on the server"
          : phase === "fix-running"
            ? "Checker-Fix-BlockPort running"
            : phase === "fix-failed"
              ? "Fix did not complete"
              : phase === "verifying" ||
                  phase === "verified" ||
                  phase === "verification-failed"
                ? "Checker-Fix-BlockPort completed"
                : "Not started",
      actionLabel: phase === "fix-failed" ? "Try again" : undefined,
      onAction: phase === "fix-failed" ? retryFix : undefined,
    },
    {
      id: "verified",
      label: "Verified",
      state:
        phase === "verified"
          ? "done"
          : phase === "verification-failed"
            ? "failed"
            : phase === "verifying"
              ? "active"
              : "pending",
      detail:
        phase === "verified"
          ? "Blocked by firewall confirmed"
          : phase === "verification-failed"
            ? "Rescan did not confirm"
            : phase === "verifying"
              ? "Fresh rescan running"
              : "Needs a fresh rescan",
      time:
        phase === "verified" && comparison?.after.finishedAt
          ? formatTimeOfDay(comparison.after.finishedAt)
          : undefined,
      actionLabel: phase === "verification-failed" ? "Retry verification" : undefined,
      onAction: phase === "verification-failed" ? retryVerification : undefined,
    },
  ];

  const handleEscape = () => {
    const current = flowRef.current;
    if (current.drawerOpen) {
      if (current.phase === "reviewing-fix") cancelReview();
      else if (
        current.phase === "fix-failed" ||
        current.phase === "verified" ||
        current.phase === "verification-failed"
      ) {
        closeDrawer();
      }
      return;
    }
    if (askOpen) setAskOpen(false);
  };

  const actionsRef = useRef({
    runFreshScan,
    runScanAndShowResult,
    askAres,
    handleEscape,
    suspended: registerOpen,
  });

  useEffect(() => {
    aliveRef.current = true;
    return () => {
      aliveRef.current = false;
      flowTokenRef.current += 1;
      overviewTokenRef.current += 1;
      chatTokenRef.current += 1;
    };
  }, []);

  useEffect(() => {
    actionsRef.current = {
      runFreshScan,
      runScanAndShowResult,
      askAres,
      handleEscape,
      suspended: registerOpen,
    };
  });

  useEffect(() => {
    const generation = ++recoveryGenerationRef.current;
    const recoveryLive = () =>
      generation === recoveryGenerationRef.current && aliveRef.current;
    rememberLastServer(server.serverId);
    const storedServer = recallLastServer();
    if (storedServer && storedServer !== server.serverId) {
      rememberLastScan(null);
      return;
    }
    const mountRoute = parseRoute(window.location.hash);
    const storedScan = recallLastScan();
    if (!storedScan) {
      if (mountRoute.view !== "server") navigate(SERVER_ROUTE, { replace: true });
      return;
    }
    if (flowRef.current.phase !== "ready" || flowRef.current.scan !== null) return;
    void (async () => {
      let restored: Scan;
      try {
        restored = await aresApi.getScan(storedScan);
      } catch {
        if (recoveryLive()) rememberLastScan(null);
        return;
      }
      if (!recoveryLive()) return;
      const usable =
        restored.serverId === server.serverId &&
        isTerminalScanStatus(restored.status) &&
        restored.status !== "failed";
      if (!usable) {
        rememberLastScan(null);
        navigate(SERVER_ROUTE, { replace: true });
        return;
      }
      scanIdRef.current = restored.scanId;
      applyFlow({
        ...INITIAL_PROOF_FLOW,
        phase: "scan-complete",
        scan: restored,
        returnPhase: "scan-complete",
      });
      const list = scanFindings(restored);
      const listSummary = summarize(list);
      const listVerdict = computeVerdict(list);
      const listPriority = pickPriorityFinding(list);
      const listHeadline = headlineFor(restored, list, listVerdict, listPriority);
      log({
        actor: "ARES",
        target: server.name,
        text: `Restored scan ${shortId(restored.scanId)} after a refresh — ${pluralize(list.length, "finding")}, ${listSummary.criticalHighUnblocked} critical/high unblocked. The AI review is not re-requested automatically.`,
        tone: "info",
      });
      announce(`Restored the last finished scan. ${listHeadline}`);
      if (mountRoute.view === "fix" && mountRoute.findingId) {
        const target = list.find((item) => item.findingId === mountRoute.findingId);
        if (target && canOfferFix(target)) openReview(target);
        else navigate({ view: "fixes", findingId: null }, { replace: true });
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [server.serverId]);

  useEffect(() => {
    const current = flowRef.current;
    if (route.view === "fix" || !current.drawerOpen) return;
    if (current.phase === "reviewing-fix") {
      cancelReview();
      return;
    }
    if (
      current.phase === "fix-failed" ||
      current.phase === "verified" ||
      current.phase === "verification-failed"
    ) {
      applyFlow({ ...current, drawerOpen: false });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [route.view, route.findingId]);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      const actions = actionsRef.current;
      if (actions.suspended) return;
      if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey) return;
      if (event.key === "Escape") {
        actions.handleEscape();
        return;
      }
      const target = event.target as HTMLElement | null;
      const typing =
        target !== null &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable);
      if (typing) return;
      if (flowRef.current.drawerOpen) return;
      if (event.key === "r" || event.key === "R") {
        if (
          isEngineBusy(flowRef.current.phase) ||
          flowRef.current.phase === "reviewing-fix" ||
          flowRef.current.drawerOpen
        ) {
          return;
        }
        actions.runScanAndShowResult();
      } else if (event.key === "?") {
        event.preventDefault();
        actions.askAres();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  // ---- render ----
  const drawerOpen =
    flow.drawerOpen &&
    (phase === "reviewing-fix" ||
      phase === "fix-queued" ||
      phase === "fix-running" ||
      phase === "verifying" ||
      phase === "verified" ||
      phase === "verification-failed" ||
      phase === "fix-failed");

  const urgentFixes = groups
    .filter((group) => bucketOf(group, comparison) === "fixFirst")
    .reduce((total, group) => total + group.findings.filter(canOfferFix).length, 0);

  const hasScan = terminalScan !== null;

  const heroCoreState: CoreState = !verdict
    ? scanning
      ? "scanning"
      : "idle"
    : verdict.level === "high"
      ? "danger"
      : verdict.level === "attention"
        ? "attention"
        : phase === "verified"
          ? "verified"
          : "protected";

  const navigateTo = (view: ViewName) => {
    go({ view, findingId: null });
  };

  const openFixes = () => go({ view: "fixes", findingId: null });
  const openResult = () => go({ view: "result", findingId: null });
  const openActivity = () => go({ view: "activity", findingId: null });

  const askRail = (
    <AskAres
      scan={terminalScan}
      scanning={scanning}
      findings={findings}
      messages={messages}
      input={chatInput}
      sending={chatSending}
      pendingPrompt={pendingPrompt}
      error={chatError}
      focusSignal={focusSignal}
      variant="rail"
      onInputChange={setChatInput}
      onSend={(prompt) => void sendChat(prompt)}
      onRetry={retryChat}
      onClear={clearChat}
      onInspectFinding={inspectFinding}
    />
  );

  const askSheet = (
    <AskAres
      scan={terminalScan}
      scanning={scanning}
      findings={findings}
      messages={messages}
      input={chatInput}
      sending={chatSending}
      pendingPrompt={pendingPrompt}
      error={chatError}
      focusSignal={focusSignal}
      variant="sheet"
      onInputChange={setChatInput}
      onSend={(prompt) => void sendChat(prompt)}
      onRetry={retryChat}
      onClear={clearChat}
      onInspectFinding={inspectFinding}
      onClose={() => setAskOpen(false)}
    />
  );

  return (
    <div className={cn("console-stage", `tone-${tone}`)}>
      <div className="console-bg" aria-hidden="true" />
      <div className="sr-only" role="status" aria-live="polite">
        {announcement}
      </div>

      <CommandBar
        server={server}
        servers={servers}
        refreshingServers={refreshingServers}
        canRunScan={canRunScan}
        runDisabledReason={runDisabledReason}
        scanning={scanning}
        onSelectServer={onSelectServer}
        onRefreshServers={onRefreshServers}
        onRegisterServer={onOpenRegister}
        onRunScan={runScanAndShowResult}
        onAskAres={() => askAres()}
      />

      <ConsoleNav
        route={route}
        hasScan={hasScan}
        urgentFixes={urgentFixes}
        onNavigate={navigateTo}
        onBack={goBack}
        canGoBack={navDepth > 0}
        contextLabel={
          hasScan && terminalScan
            ? `${server.name} · scan ${shortId(terminalScan.scanId)}`
            : server.name
        }
      />

      <main className="mx-auto w-full max-w-[1500px] px-4 pb-16 pt-5 sm:px-6 lg:px-8">
        <div className="space-y-4">
          {configuredOfflineReason && (
            <AlertBanner tone="warning" role="status">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span>
                  <span className="font-semibold">{server.name}:</span>{" "}
                  {configuredOfflineReason}
                </span>
                <button
                  type="button"
                  onClick={onRefreshServers}
                  disabled={refreshingServers}
                  className={SMALL_BUTTON}
                >
                  {refreshingServers ? <Spinner size={12} /> : null}
                  Refresh status
                </button>
              </div>
            </AlertBanner>
          )}
          {serverListError && (
            <AlertBanner tone="danger">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span>
                  <span className="font-semibold">Could not refresh servers.</span>{" "}
                  {serverListError}
                </span>
                <button
                  type="button"
                  onClick={onRefreshServers}
                  disabled={refreshingServers}
                  className={SMALL_BUTTON}
                >
                  {refreshingServers ? <Spinner size={12} /> : null}
                  Try again
                </button>
              </div>
            </AlertBanner>
          )}
        </div>

        <div className="mt-4">
          {route.view === "server" && (
            <ServerView
              server={server}
              servers={servers}
              serverListError={serverListError}
              refreshingServers={refreshingServers}
              coreState={heroCoreState}
              phase={phase}
              scanning={scanning}
              canRunScan={canRunScan}
              runDisabledReason={runDisabledReason}
              terminalScan={terminalScan}
              findingsCount={findings.length}
              urgentFixes={urgentFixes}
              activityCount={activity.length}
              onRunScan={runScanAndShowResult}
              onOpenRegister={onOpenRegister}
              onRefreshServers={onRefreshServers}
              onSelectServer={onSelectServer}
              onOpenResult={openResult}
              onOpenFixes={openFixes}
              onOpenActivity={openActivity}
            />
          )}

          {route.view === "result" && (
            <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_340px] xl:grid-cols-[minmax(0,1fr)_372px]">
              <div className="min-w-0 space-y-5">
                <ProofTimeline steps={steps} />

                <ResultView
                  serverName={server.name}
                  serverStatus={server.status}
                  phase={phase}
                  scan={scan}
                  terminalScan={terminalScan}
                  findings={findings}
                  groups={groups}
                  verdict={verdict}
                  summary={summary}
                  headline={headline}
                  priority={priority}
                  priorityGroup={priorityGroup}
                  fixTarget={fixTarget}
                  comparison={comparison}
                  urgentFixes={urgentFixes}
                  scanning={scanning}
                  busy={busy || flow.drawerOpen}
                  canRunScan={canRunScan}
                  runDisabledReason={runDisabledReason}
                  partialFailures={partialFailures}
                  scanError={flow.scanError}
                  verifyError={flow.verifyError}
                  scanStartedAt={flow.scanStartedAt}
                  verifyStartedAt={flow.verifyStartedAt}
                  overview={overview}
                  filter={filter}
                  expandedKey={expandedKey}
                  onRunScan={() => void runFreshScan()}
                  onReviewFix={openReview}
                  onOpenFixes={openFixes}
                  onAskWhy={(finding) => {
                    askAres(
                      finding
                        ? whyQuestion(finding)
                        : `What should I fix first on ${server.name}?`,
                    );
                  }}
                  onRetryOverview={retryOverview}
                  onInspectFinding={inspectFinding}
                  onRetryVerification={retryVerification}
                  onAskRemains={askRemains}
                  onFilterChange={setFilter}
                  onToggleGroup={setExpandedKey}
                />
              </div>

              <aside className="hidden lg:block">
                <div className="sticky top-[4.75rem]">{askRail}</div>
              </aside>
            </div>
          )}

          {route.view === "fixes" && (
            <FixesView
              serverName={server.name}
              scan={terminalScan}
              groups={groups}
              comparison={comparison}
              busy={busy}
              busyReason={runDisabledReason}
              canRunScan={canRunScan}
              runDisabledReason={runDisabledReason}
              onOpenFix={openReview}
              onRunScan={runScanAndShowResult}
              onOpenResult={openResult}
            />
          )}

          {route.view === "fix" &&
            (drawerOpen ? (
              <FixDetailView
                phase={phase}
                serverName={server.name}
                finding={drawerFinding}
                groupListeners={drawerGroupListeners}
                comparison={comparison}
                fix={flow.fix}
                fixError={flow.fixError}
                verifyError={flow.verifyError}
                acknowledged={flow.acknowledged}
                fixStartedAt={flow.fixStartedAt}
                verifyStartedAt={flow.verifyStartedAt}
                verifyScanId={verifyScanId}
                onAcknowledge={(checked) =>
                  applyFlow({ ...flowRef.current, acknowledged: checked })
                }
                onApprove={() => void approveFix()}
                onCancelReview={leaveFixDetail}
                onClose={closeDrawer}
                onRetryFix={retryFix}
                onRetryVerification={retryVerification}
                onAskRemains={askRemains}
                onViewProof={viewProof}
                onBack={openFixes}
              />
            ) : (
              <section
                className="surface anim-rise px-5 py-10 text-center"
                aria-label="No fix is open"
              >
                <h2 className="font-display text-[20px] font-bold text-white">
                  No fix is open right now
                </h2>
                <p className="mx-auto mt-2 max-w-md text-[13.5px] leading-relaxed text-slate-400">
                  A fix detail opens from a finished scan. Nothing is approved until you tick the
                  acknowledgement, and nothing is claimed until a fresh rescan proves it.
                </p>
                <div className="mt-4 flex flex-wrap justify-center gap-2">
                  <button type="button" className={SMALL_BUTTON} onClick={openFixes}>
                    Open fixes
                  </button>
                  <button type="button" className={SMALL_BUTTON} onClick={openResult}>
                    Open result
                  </button>
                </div>
              </section>
            ))}

          {route.view === "activity" && (
            <ActivityView
              serverName={server.name}
              entries={activity}
              onOpenResult={openResult}
              hasScan={hasScan}
            />
          )}
        </div>
      </main>

      {route.view === "result" && (
        <button
          type="button"
          onClick={() => askAres()}
          className="fixed bottom-5 right-5 z-30 inline-flex items-center gap-2 rounded-full border border-[#5aa7ff]/45 bg-[#0b1420] px-4 py-2.5 text-[13.5px] font-semibold text-[#c8dfff] shadow-2xl transition-colors hover:bg-[#12233a] lg:hidden"
        >
          Ask ARES
          <span className="rounded-full bg-[#5aa7ff]/20 px-1.5 py-0.5 font-mono text-[11px] text-[#b3d4ff]">
            {messages.length > 0 ? messages.length : "?"}
          </span>
        </button>
      )}

      {askOpen && (
        <div className="fixed inset-0 z-40 flex items-end justify-center bg-black/70 backdrop-blur-sm sm:p-4 lg:hidden">
          <div className="w-full max-w-xl">{askSheet}</div>
        </div>
      )}
    </div>
  );
}
