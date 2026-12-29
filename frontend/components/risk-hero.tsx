"use client";

import { useEffect, useState } from "react";
import type { Finding, Scan, ServerStatus } from "@/lib/api";
import type { ProofPhase } from "@/lib/proof";
import { formatDateTime, formatScanDuration, formatTimeOfDay, shortId } from "@/lib/format";
import {
  canOfferFix,
  fixActionText,
  fixEligibilityNote,
  groupKeyOf,
  socketLabel,
  type RiskSummary,
  type Verdict,
} from "@/lib/risk";
import { cn, CopyId, Elapsed, ServerStatusPill, Spinner } from "@/components/ui";
import { ServerCore, type CoreState } from "@/components/server-core";
import {
  IconAlert,
  IconArrowRight,
  IconCheck,
  IconChat,
  IconEye,
  IconPlay,
  IconRadar,
  IconShieldAlert,
  IconShieldCheck,
} from "@/components/icons";

export interface PartialFailure {
  checkType: string;
  message: string | null;
}

interface RiskHeroProps {
  serverName: string;
  serverStatus: ServerStatus;
  urgentFixes: number;
  phase: ProofPhase;
  scan: Scan | null;
  terminalScan: Scan | null;
  findings: Finding[];
  verdict: Verdict | null;
  summary: RiskSummary;
  headline: string;
  priority: Finding | null;
  fixTarget: Finding | null;
  scanError: string | null;
  runDisabledReason: string | null;
  canRunScan: boolean;
  partialFailures: PartialFailure[];
  scanStartedAt: number | null;
  verifyStartedAt: number | null;
  onRunScan: () => void;
  onReviewFix: (finding: Finding) => void;
  onOpenFixes: () => void;
  onAskWhy: (finding: Finding | null) => void;
}

const PRIMARY_BUTTON =
  "inline-flex items-center justify-center gap-2 rounded-lg bg-[#ff5b3d] px-4 py-2.5 text-[14px] font-semibold text-[#190604] transition-colors hover:bg-[#ff7057] disabled:cursor-not-allowed disabled:bg-white/[0.06] disabled:text-slate-500";

const SECONDARY_BUTTON =
  "inline-flex items-center justify-center gap-2 rounded-lg border border-white/10 bg-white/[0.03] px-4 py-2.5 text-[14px] font-medium text-slate-200 transition-colors hover:border-white/20 hover:bg-white/[0.06] hover:text-white disabled:cursor-not-allowed disabled:opacity-50";

const SCAN_STEPS = [
  "Sending fixed Checker through AWS Systems Manager",
  "Reading listening services inside Ubuntu",
  "Classifying exposure with deterministic rules",
  "Preparing AI explanation",
];

const VERIFY_STEPS = [
  "Running a fresh fixed Checker on the server",
  "Re-reading listening services and firewall state",
  "Comparing the new scan with the previous one",
];

function PacingSteps({ items }: { items: string[] }) {
  const [stage, setStage] = useState(0);
  useEffect(() => {
    const id = window.setInterval(() => {
      setStage((current) => Math.min(items.length - 1, current + 1));
    }, 2400);
    return () => window.clearInterval(id);
  }, [items.length]);

  return (
    <ol className="space-y-2.5">
      {items.map((item, index) => {
        const state =
          index < stage ? "done" : index === stage ? "active" : "pending";
        return (
          <li key={item} className="flex items-start gap-3 text-[14px] leading-snug">
            <span
              className={cn(
                "mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border",
                state === "done"
                  ? "border-[#35e0b0]/50 bg-[#35e0b0]/10 text-[#35e0b0]"
                  : state === "active"
                    ? "border-[#ff8a72]/60 bg-[#ff5b3d]/10 text-[#ffb3a3]"
                    : "border-white/10 text-slate-600",
              )}
            >
              {state === "done" ? (
                <IconCheck size={12} />
              ) : state === "active" ? (
                <span className="status-pulse h-1.5 w-1.5 rounded-full bg-current" />
              ) : (
                <span className="font-mono text-[10px]">{index + 1}</span>
              )}
            </span>
            <span className={state === "pending" ? "text-slate-500" : "text-slate-200"}>
              {item}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

function StatTile({
  label,
  value,
  hint,
  tone = "neutral",
}: {
  label: string;
  value: number;
  hint: string;
  tone?: "neutral" | "danger" | "warn" | "safe" | "accent";
}) {
  const valueTone =
    tone === "danger"
      ? "text-[#ff917c]"
      : tone === "warn"
        ? "text-[#ffd28a]"
        : tone === "safe"
          ? "text-[#8ff3d7]"
          : tone === "accent"
            ? "text-[#ffb3a3]"
            : "text-white";
  return (
    <div className="surface-inset px-3.5 py-3">
      <div className="text-[12px] font-semibold uppercase tracking-[0.1em] text-slate-500">
        {label}
      </div>
      <div className={cn("font-display mt-1 text-[26px] font-bold leading-none tabular-nums", valueTone)}>
        {value}
      </div>
      <div className="mt-1.5 text-[11.5px] leading-snug text-slate-500">{hint}</div>
    </div>
  );
}

function HeroShell({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <section className={cn("surface relative overflow-hidden px-5 py-6 sm:px-8 sm:py-8", className)}>
      {children}
    </section>
  );
}

export function RiskHero({
  serverName,
  serverStatus,
  urgentFixes,
  phase,
  scan,
  terminalScan,
  findings,
  verdict,
  summary,
  headline,
  priority,
  fixTarget,
  scanError,
  runDisabledReason,
  canRunScan,
  partialFailures,
  scanStartedAt,
  verifyStartedAt,
  onRunScan,
  onReviewFix,
  onOpenFixes,
  onAskWhy,
}: RiskHeroProps) {
  if (phase === "scanning") {
    const scanRef = scan ? shortId(scan.scanId) : null;
    const since = scanStartedAt;
    return (
      <HeroShell>
        <span
          aria-hidden="true"
          className="scan-sweep pointer-events-none absolute inset-x-0 top-0 h-28 bg-gradient-to-b from-[#ff5b3d]/12 to-transparent"
        />
        <div className="relative flex flex-col gap-6 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2 text-[12px] font-semibold uppercase tracking-[0.16em] text-[#ff9a83]">
              <IconRadar size={14} />
              Scanning
              <span className="text-slate-600">·</span>
              <span className="text-slate-400">Fixed Checker</span>
            </div>
            <h1 className="font-display mt-3 text-[28px] font-bold leading-[1.08] text-white sm:text-[36px]">
              Inspecting what {serverName} exposes.
            </h1>
            <p className="mt-2 max-w-xl text-[14px] leading-relaxed text-slate-400">
              A fixed, read-only check is running through AWS Systems Manager. No shell
              commands are typed or generated.
            </p>
            <div className="mt-5 max-w-xl">
              <PacingSteps items={SCAN_STEPS} />
            </div>
            <div className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[13px] text-slate-400">
              <span className="inline-flex items-center gap-2">
                <Spinner size={13} className="text-[#ff8a72]" />
                {since !== null ? (
                  <>
                    Elapsed <Elapsed since={since} className="font-mono text-slate-200" />
                  </>
                ) : (
                  <span>Starting timer…</span>
                )}
              </span>
              {scanRef ? (
                <span className="font-mono text-[12.5px] text-slate-500">
                  Scan {scanRef} · {scan?.status ?? "queued"}
                </span>
              ) : (
                <span className="font-mono text-[12.5px] text-slate-500">Requesting scan…</span>
              )}
            </div>
          </div>
          <ServerCore state="scanning" size={170} className="self-center sm:self-auto" />
        </div>
      </HeroShell>
    );
  }

  if (phase === "verifying") {
    const scanRef = scan ? shortId(scan.scanId) : null;
    const since = verifyStartedAt;
    return (
      <HeroShell>
        <span
          aria-hidden="true"
          className="scan-sweep pointer-events-none absolute inset-x-0 top-0 h-28 bg-gradient-to-b from-[#5aa7ff]/12 to-transparent"
        />
        <div className="relative flex flex-col gap-6 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2 text-[12px] font-semibold uppercase tracking-[0.16em] text-[#9cc8ff]">
              <IconShieldCheck size={14} />
              Verifying fix
              <span className="text-slate-600">·</span>
              <span className="text-slate-400">Fresh rescan</span>
            </div>
            <h1 className="font-display mt-3 text-[28px] font-bold leading-[1.08] text-white sm:text-[36px]">
              Rescanning to confirm the block.
            </h1>
            <p className="mt-2 max-w-xl text-[14px] leading-relaxed text-slate-400">
              The fix reported complete. ARES is running a new fixed scan — a fix only becomes{" "}
              <span className="text-slate-200">Verified by rescan</span> when this scan reports
              the port Blocked by firewall.
            </p>
            <div className="mt-5 max-w-xl">
              <PacingSteps items={VERIFY_STEPS} />
            </div>
            <div className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[13px] text-slate-400">
              <span className="inline-flex items-center gap-2">
                <Spinner size={13} className="text-[#7fb8ff]" />
                {since !== null ? (
                  <>
                    Elapsed <Elapsed since={since} className="font-mono text-slate-200" />
                  </>
                ) : (
                  <span>Starting timer…</span>
                )}
              </span>
              {scanRef ? (
                <span className="font-mono text-[12.5px] text-slate-500">
                  Verification scan {scanRef} · {scan?.status ?? "queued"}
                </span>
              ) : (
                <span className="font-mono text-[12.5px] text-slate-500">
                  Starting verification scan…
                </span>
              )}
            </div>
          </div>
          <ServerCore state="fixing" size={170} className="self-center sm:self-auto" />
        </div>
      </HeroShell>
    );
  }

  if (phase === "ready") {
    return (
      <HeroShell>
        <div className="flex flex-col-reverse gap-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2 text-[12px] font-semibold uppercase tracking-[0.16em] text-slate-500">
              Ready to scan
              <span className="text-slate-600">·</span>
              <span className="text-slate-400">{serverName}</span>
            </div>
            <h1 className="font-display mt-3 max-w-2xl text-[30px] font-bold leading-[1.05] text-white sm:text-[40px]">
              Know what your server exposes. Fix only what you approve.
            </h1>
            <p className="mt-3 max-w-2xl text-[14.5px] leading-relaxed text-slate-400">
              ARES runs a fixed security check on {serverName}, explains what it finds in plain
              English, and applies only the firewall fixes you approve — then rescans to prove
              them.
            </p>
            <div className="mt-4 flex flex-wrap gap-2">
              {["Fixed Checker only", "Human approval required", "AI explains. Rules classify. You approve."].map(
                (chip) => (
                  <span
                    key={chip}
                    className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.03] px-2.5 py-1 text-[12.5px] text-slate-300"
                  >
                    <span className="h-1.5 w-1.5 rounded-full bg-[#35e0b0]" />
                    {chip}
                  </span>
                ),
              )}
            </div>
            <div className="mt-6 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={onRunScan}
                disabled={!canRunScan}
                className={PRIMARY_BUTTON}
              >
                <IconPlay size={15} />
                Run security scan
              </button>
              <span className="inline-flex items-center gap-1.5 text-[12.5px] text-slate-500">
                First scan is read-only. Nothing changes until you approve a fix.
              </span>
            </div>
            {!canRunScan && runDisabledReason && (
              <p className="mt-2 text-[12.5px] text-[#ffd996]">{runDisabledReason}</p>
            )}
          </div>
          <ServerCore
            state={canRunScan ? "idle" : "offline"}
            size={160}
            className="self-center sm:self-auto"
          />
        </div>
      </HeroShell>
    );
  }

  if (phase === "scan-failed" || !terminalScan) {
    const failureText =
      scanError ??
      partialFailures.find((item) => item.message)?.message ??
      "The fixed Checker did not return a usable result. Nothing was changed on the server.";
    return (
      <HeroShell>
        <div className="flex flex-col-reverse gap-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2 text-[12px] font-semibold uppercase tracking-[0.16em] text-[#ff9a83]">
              <IconAlert size={14} />
              Scan failed
              <span className="text-slate-600">·</span>
              <span className="text-slate-400">
                {scan ? `scan ${shortId(scan.scanId)}` : "scan not created"}
              </span>
            </div>
            <h1 className="font-display mt-3 text-[30px] font-bold leading-[1.06] text-white sm:text-[38px]">
              The scan didn’t finish. Nothing was verified.
            </h1>
            <p className="mt-3 max-w-xl text-[14px] leading-relaxed text-slate-400">
              {failureText}
            </p>
            <div className="mt-5 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={onRunScan}
                disabled={!canRunScan}
                className={PRIMARY_BUTTON}
              >
                <IconRadar size={15} />
                Retry scan
              </button>
              {!canRunScan && runDisabledReason && (
                <span className="text-[12.5px] text-[#ffd996]">{runDisabledReason}</span>
              )}
            </div>
          </div>
          <ServerCore state="attention" size={150} className="self-center sm:self-auto" />
        </div>
      </HeroShell>
    );
  }

  const activeVerdict: Verdict = verdict ?? { level: "protected", label: "PROTECTED" };
  const verdictTone =
    phase === "verified"
      ? "#35e0b0"
      : activeVerdict.level === "high"
        ? "#ff8a72"
        : activeVerdict.level === "attention"
          ? "#f5b454"
          : "#35e0b0";
  const coreState: CoreState =
    phase === "verified"
      ? "verified"
      : activeVerdict.level === "high"
        ? "danger"
        : activeVerdict.level === "attention"
          ? "attention"
          : "protected";

  const duration = formatScanDuration(terminalScan.startedAt, terminalScan.finishedAt);
  const startedText = terminalScan.startedAt
    ? formatDateTime(terminalScan.startedAt)
    : "start time not reported";
  const finishedText = terminalScan.finishedAt
    ? formatTimeOfDay(terminalScan.finishedAt)
    : "finish time not reported";

  const priorityGroupHasFix =
    priority !== null &&
    findings.some(
      (finding) => groupKeyOf(finding) === groupKeyOf(priority) && canOfferFix(finding),
    );

  let supportLine: string;
  if (findings.length === 0) {
    supportLine =
      "The fixed Checker returned no findings. Nothing was changed on the server.";
  } else if (activeVerdict.level === "protected") {
    supportLine =
      "Nothing publicly reachable needs action. Ports marked Blocked by firewall stay protected by firewall rules.";
  } else if (priority && !priorityGroupHasFix && fixTarget) {
    supportLine = `The top finding has no automated fix. Next supported fix: ${fixActionText(fixTarget)}.`;
  } else if (priority && !priorityGroupHasFix) {
    supportLine =
      fixEligibilityNote(priority) ??
      "No automated fix is available for this finding. Ask ARES for the safe manual path.";
  } else if (fixTarget) {
    supportLine = `Next action: ${fixActionText(fixTarget)} with fixed Checker Checker-Fix-BlockPort. You approve before anything runs.`;
  } else {
    supportLine = "Reviewed every finding — nothing is eligible for an automated fix.";
  }

  return (
    <HeroShell className="sm:py-9">
      <div className="flex flex-col-reverse gap-5 lg:flex-row lg:items-center lg:justify-between">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="font-display text-[15px] font-bold tracking-tight text-white">
              {serverName}
            </span>
            <ServerStatusPill status={serverStatus} />
            {terminalScan.status === "partial" && (
              <span className="rounded-full border border-[#f5b454]/40 bg-[#f5b454]/10 px-2 py-0.5 text-[11.5px] font-semibold text-[#ffd996]">
                Partial scan
              </span>
            )}
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-2 text-[12px] font-semibold uppercase tracking-[0.16em] text-slate-500">
            <span>Scan verdict</span>
            <span className="text-slate-600">·</span>
            <CopyId id={terminalScan.scanId} className="normal-case tracking-normal" />
          </div>

          <div
            className="mt-3 flex items-center gap-3 text-[13px] font-extrabold uppercase tracking-[0.24em]"
            style={{ color: verdictTone }}
          >
            <span aria-hidden="true" className="h-px w-8" style={{ background: verdictTone }} />
            {phase === "verified" && activeVerdict.level === "protected"
              ? "PROTECTED · VERIFIED"
              : activeVerdict.label}
          </div>

          <h1 className="font-display mt-2 max-w-3xl text-balance text-[30px] font-bold leading-[1.06] text-white sm:text-[38px] xl:text-[44px]">
            {phase === "verified"
              ? "The fix is verified by rescan."
              : headline || "Scan finished."}
          </h1>
          <p className="mt-3 max-w-2xl text-[14.5px] leading-relaxed text-slate-400">
            {phase === "verified"
              ? "A new scan re-read this server and confirms the approved port is now Blocked by firewall. Details are in the verification proof below."
              : supportLine}
          </p>

          {terminalScan.status === "partial" && (
            <div
              role="status"
              className="mt-4 max-w-2xl rounded-xl border border-[#f5b454]/35 bg-[#f5b454]/[0.07] px-3.5 py-3 text-[13px] leading-relaxed text-[#ffe3b3]"
            >
              <span className="font-semibold">Partial scan.</span> Some checks did not
              complete, so findings only reflect the checks that ran.
              {partialFailures.length > 0 && (
                <ul className="mt-1.5 list-disc space-y-0.5 pl-5 text-[12.5px]">
                  {partialFailures.map((failure) => (
                    <li key={failure.checkType}>
                      <span className="font-mono">{failure.checkType}</span>
                      {failure.message ? ` — ${failure.message}` : ""}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}

          {scanError && (
            <div
              role="alert"
              className="mt-4 max-w-2xl rounded-xl border border-[#ff5b3d]/35 bg-[#ff5b3d]/[0.07] px-3.5 py-3 text-[13px] leading-relaxed text-[#ffc9bd]"
            >
              <span className="font-semibold">Last request failed.</span> {scanError}
            </div>
          )}

          <div className="mt-6 flex flex-wrap items-center gap-3">
            {urgentFixes > 0 && (
              <button
                type="button"
                onClick={onOpenFixes}
                className={PRIMARY_BUTTON}
                title="Opens the fixes list for this server"
              >
                <IconShieldAlert size={15} />
                Fix it · {urgentFixes} urgent {urgentFixes === 1 ? "fix" : "fixes"}
              </button>
            )}
            {fixTarget ? (
              <button
                type="button"
                onClick={() => onReviewFix(fixTarget)}
                disabled={phase === "fix-queued" || phase === "fix-running"}
                className={urgentFixes > 0 ? SECONDARY_BUTTON : PRIMARY_BUTTON}
              >
                <IconEye size={15} />
                Review fix · {fixActionText(fixTarget)}
              </button>
            ) : null}
            {!fixTarget || urgentFixes > 0 ? (
              <button
                type="button"
                onClick={onRunScan}
                disabled={!canRunScan}
                className={SECONDARY_BUTTON}
                title={canRunScan ? undefined : (runDisabledReason ?? undefined)}
              >
                <IconRadar size={15} />
                Run another scan
              </button>
            ) : (
              <button
                type="button"
                onClick={onRunScan}
                disabled={!canRunScan}
                className={cn(
                  PRIMARY_BUTTON,
                  !canRunScan && "border border-white/10 bg-transparent text-slate-400",
                )}
              >
                <IconRadar size={15} />
                Run another scan
              </button>
            )}
            <button
              type="button"
              onClick={() => onAskWhy(priority)}
              className={SECONDARY_BUTTON}
            >
              <IconChat size={15} />
              {priority ? "Ask ARES why" : "Ask ARES what remains"}
              <IconArrowRight size={14} className="opacity-60" />
            </button>
          </div>
          {!canRunScan && runDisabledReason && (
            <p className="mt-2 text-[12.5px] text-[#ffd996]">{runDisabledReason}</p>
          )}

          <div className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-1 text-[12.5px] text-slate-500">
            <span>
              Started <span className="text-slate-300">{startedText}</span>
            </span>
            <span aria-hidden="true" className="text-slate-700">·</span>
            <span>
              Finished <span className="text-slate-300">{finishedText}</span>
            </span>
            <span aria-hidden="true" className="text-slate-700">·</span>
            <span>
              Duration <span className="text-slate-300">{duration ?? "not reported"}</span>
            </span>
          </div>
        </div>

        <div className="flex flex-col items-center self-center lg:self-center">
          <ServerCore state={coreState} size={180} className="hidden sm:block" />
          <ServerCore state={coreState} size={104} className="sm:hidden" />
          {priority && (
            <div className="mt-1 hidden max-w-[210px] text-center text-[12px] leading-snug text-slate-500 sm:block">
              Focus: {priority.serviceName.toUpperCase()} {socketLabel(priority)}
            </div>
          )}
        </div>
      </div>

      <div className="mt-7 grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-5">
        <StatTile label="Findings" value={summary.total} hint="listeners reported by this scan" />
        <StatTile
          label="Critical / High"
          value={summary.criticalHighUnblocked}
          hint="unblocked and public-facing risk"
          tone={summary.criticalHighUnblocked > 0 ? "danger" : "neutral"}
        />
        <StatTile
          label="Public listeners"
          value={summary.publicListeners}
          hint="wildcard addresses, not blocked"
          tone={summary.publicListeners > 0 ? "warn" : "neutral"}
        />
        <StatTile
          label="Blocked by firewall"
          value={summary.blockedByFirewall}
          hint="reported blocked in this scan"
          tone={summary.blockedByFirewall > 0 ? "safe" : "neutral"}
        />
        <StatTile
          label="Pending fixes"
          value={summary.pendingFixes}
          hint="eligible, awaiting your approval"
          tone={summary.pendingFixes > 0 ? "accent" : "neutral"}
        />
      </div>
    </HeroShell>
  );
}
