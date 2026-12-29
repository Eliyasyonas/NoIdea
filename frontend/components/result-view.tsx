"use client";

import type { Finding, Scan, ServerStatus } from "@/lib/api";
import type { ProofPhase } from "@/lib/proof";
import {
  exposureOf,
  type FindingGroup,
  type RiskSummary,
  type VerificationComparison,
  type Verdict,
} from "@/lib/risk";
import type { ScanProgressInput } from "@/lib/scan-progress";
import { AlertBanner, Spinner, cn } from "@/components/ui";
import {
  IconArrowRight,
  IconList,
  IconPlay,
  IconRadar,
  IconSparkles,
} from "@/components/icons";
import { RiskHero, type PartialFailure } from "@/components/risk-hero";
import { ScanProgress } from "@/components/scan-progress";
import { BeforeAfterChart, ExposureDiagram, SeverityDonut, SeverityShareBar, type ExposureCounts } from "@/components/charts";
import { PriorityFinding } from "@/components/priority-finding";
import { VerificationPanel } from "@/components/verification-panel";
import { AiReview, type AiReviewState } from "@/components/ai-review";
import { FindingsTable, type FindingsFilter } from "@/components/findings-table";

export interface ResultViewProps {
  serverName: string;
  serverStatus: ServerStatus;
  phase: ProofPhase;
  scan: Scan | null;
  terminalScan: Scan | null;
  findings: Finding[];
  groups: FindingGroup[];
  verdict: Verdict | null;
  summary: RiskSummary;
  headline: string;
  priority: Finding | null;
  priorityGroup: FindingGroup | null;
  fixTarget: Finding | null;
  comparison: VerificationComparison | null;
  urgentFixes: number;
  scanning: boolean;
  busy: boolean;
  canRunScan: boolean;
  runDisabledReason: string | null;
  partialFailures: PartialFailure[];
  scanError: string | null;
  verifyError: string | null;
  scanStartedAt: number | null;
  verifyStartedAt: number | null;
  overview: AiReviewState;
  filter: FindingsFilter;
  expandedKey: string | null;
  onRunScan: () => void;
  onReviewFix: (finding: Finding) => void;
  onOpenFixes: () => void;
  onAskWhy: (finding: Finding | null) => void;
  onRetryOverview: () => void;
  onInspectFinding: (findingId: string) => void;
  onRetryVerification: () => void;
  onAskRemains: () => void;
  onFilterChange: (filter: FindingsFilter) => void;
  onToggleGroup: (key: string | null) => void;
}

const PRIMARY_CTA =
  "inline-flex items-center gap-2 rounded-xl bg-[#ff5b3d] px-4 py-2.5 text-[13.5px] font-bold text-[#190604] transition-colors hover:bg-[#ff7057] disabled:cursor-not-allowed disabled:bg-white/[0.06] disabled:text-slate-500";

const GHOST_CTA =
  "inline-flex items-center gap-2 rounded-xl border border-white/12 bg-white/[0.03] px-4 py-2.5 text-[13.5px] font-semibold text-slate-200 transition-colors hover:border-white/25 hover:text-white disabled:cursor-not-allowed disabled:opacity-50";

export function ResultView(props: ResultViewProps) {
  const {
    serverName,
    serverStatus,
    phase,
    scan,
    terminalScan,
    findings,
    groups,
    verdict,
    summary,
    headline,
    priority,
    priorityGroup,
    fixTarget,
    comparison,
    urgentFixes,
    scanning,
    busy,
    canRunScan,
    runDisabledReason,
    partialFailures,
    scanError,
    verifyError,
    scanStartedAt,
    verifyStartedAt,
    overview,
    filter,
    expandedKey,
    onRunScan,
    onReviewFix,
    onOpenFixes,
    onAskWhy,
    onRetryOverview,
    onInspectFinding,
    onRetryVerification,
    onAskRemains,
    onFilterChange,
    onToggleGroup,
  } = props;

  const exposureCounts: ExposureCounts = {
    publicListeners: summary.publicListeners,
    loopback: summary.loopback,
    privateInterface: findings.filter((finding) => exposureOf(finding) === "private").length,
    blocked: summary.blockedByFirewall,
  };

  const progressInput: ScanProgressInput = {
    phase,
    scan,
    overviewKind: overview.kind,
    findingsCount: findings.length,
    verifying: phase === "verifying",
    startedAt: scan?.startedAt ? (Date.parse(scan.startedAt) || null) : null,
  };

  const showProgress = phase === "scanning" || phase === "verifying";
  const firstScanEmpty = !terminalScan && !scan && phase === "ready" && !scanError;

  return (
    <div className="space-y-5">
      {showProgress ? (
        <ScanProgress input={progressInput} />
      ) : firstScanEmpty ? (
        <section className="surface anim-rise px-5 py-8 text-center sm:px-8" aria-label="No scan yet">
          <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl border border-white/10 bg-white/[0.04] text-[#ff9a83]">
            <IconRadar size={22} />
          </span>
          <h2 className="font-display mt-4 text-[24px] font-bold text-white">
            No scan yet for {serverName}
          </h2>
          <p className="mx-auto mt-2 max-w-xl text-[14px] leading-relaxed text-slate-400">
            ARES shows nothing until a real scan finishes. Nothing on this page is invented — run
            the fixed Checker and every number below comes from that scan.
          </p>
          <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={onRunScan}
              disabled={!canRunScan}
              className={PRIMARY_CTA}
              title={canRunScan ? undefined : (runDisabledReason ?? undefined)}
            >
              {busy ? <Spinner size={15} /> : <IconPlay size={15} />}
              Run security scan
            </button>
            <button type="button" onClick={() => onAskWhy(null)} className={GHOST_CTA}>
              <IconSparkles size={15} />
              Ask ARES what it does
            </button>
          </div>
          {!canRunScan && runDisabledReason && (
            <p className="mt-3 text-[12.5px] text-[#ffd996]">{runDisabledReason}</p>
          )}
        </section>
      ) : (
        <div className="anim-rise">
          <RiskHero
            serverName={serverName}
            serverStatus={serverStatus}
            urgentFixes={urgentFixes}
            phase={phase}
            scan={scan}
            terminalScan={terminalScan}
            findings={findings}
            verdict={verdict}
            summary={summary}
            headline={headline}
            priority={priority}
            fixTarget={fixTarget}
            scanError={scanError}
            runDisabledReason={runDisabledReason}
            canRunScan={canRunScan}
            partialFailures={partialFailures}
            scanStartedAt={scanStartedAt}
            verifyStartedAt={verifyStartedAt}
            onRunScan={onRunScan}
            onReviewFix={onReviewFix}
            onOpenFixes={onOpenFixes}
            onAskWhy={onAskWhy}
          />
        </div>
      )}

      {phase === "verification-failed" && !comparison && (
        <AlertBanner tone="warning">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span>
              <span className="font-semibold">Verification not confirmed.</span>{" "}
              {verifyError ??
                "The verification rescan did not complete, so the block is not confirmed."}
            </span>
            <button type="button" onClick={onRetryVerification} className={GHOST_CTA}>
              Retry verification scan
            </button>
          </div>
        </AlertBanner>
      )}

      {terminalScan && (
        <div className="grid items-start gap-4 lg:grid-cols-2">
          <SeverityDonut summary={summary} />
          <SeverityShareBar summary={summary} />
          <div className="lg:col-span-2">
            <ExposureDiagram counts={exposureCounts} serverName={serverName} />
          </div>
        </div>
      )}

      {comparison && (phase === "verified" || phase === "verification-failed") && (
        <div className="anim-rise space-y-4">
          <VerificationPanel
            comparison={comparison}
            phase={phase}
            verifyError={verifyError}
            canRunScan={canRunScan}
            runDisabledReason={runDisabledReason}
            onRunScan={onRunScan}
            onRetryVerification={onRetryVerification}
            onAskRemains={onAskRemains}
          />
          <BeforeAfterChart comparison={comparison} />
        </div>
      )}

      {terminalScan && (
        <div className="anim-rise flex flex-wrap items-center justify-between gap-3 surface px-4 py-3.5">
          <p className="text-[13px] leading-relaxed text-slate-400">
            {urgentFixes > 0 ? (
              <>
                <span className="font-semibold text-[#ff917c]">
                  {urgentFixes} urgent {urgentFixes === 1 ? "fix" : "fixes"}
                </span>{" "}
                are waiting for your approval. ARES proposes one exact action per fix and verifies
                it with a fresh rescan.
              </>
            ) : fixTarget ? (
              <>One fix is available. ARES proposes one exact action and verifies it with a fresh rescan.</>
            ) : (
              <>No automated fix is offered for this scan. ARES will not change anything it cannot prove.</>
            )}
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" onClick={onOpenFixes} className={PRIMARY_CTA}>
              <IconList size={15} />
              {urgentFixes > 0 ? `Fix it · ${urgentFixes} urgent` : "Open fixes"}
              <IconArrowRight size={14} className="opacity-70" />
            </button>
          </div>
        </div>
      )}

      {!terminalScan && phase === "scan-failed" && (
        <ScanProgress input={progressInput} />
      )}

      {priorityGroup && (
        <div className="anim-rise">
          <PriorityFinding
            group={priorityGroup}
            serverName={serverName}
            busy={busy}
            busyReason={runDisabledReason}
            onReviewFix={onReviewFix}
            onAskWhy={(finding) => onAskWhy(finding)}
          />
        </div>
      )}

      <AiReview
        scan={terminalScan}
        scanning={scanning}
        state={overview}
        findings={findings}
        verdict={verdict}
        summary={summary}
        headline={headline}
        onRetry={onRetryOverview}
        onRegenerate={onRetryOverview}
        onInspectFinding={onInspectFinding}
        onReviewFix={onReviewFix}
      />

      {terminalScan && (
        <FindingsTable
          scanId={terminalScan.scanId}
          scanning={scanning}
          findings={findings}
          groups={groups}
          filter={filter}
          expandedKey={expandedKey}
          busy={busy}
          busyReason={runDisabledReason}
          onFilterChange={onFilterChange}
          onToggleGroup={onToggleGroup}
          onReviewFix={onReviewFix}
          onAskWhy={(finding) => onAskWhy(finding)}
        />
      )}

      {!terminalScan && !showProgress && !firstScanEmpty && scanError && (
        <AlertBanner tone="danger">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span>
              <span className="font-semibold">No usable scan result.</span> {scanError}
            </span>
            <button
              type="button"
              onClick={onRunScan}
              disabled={!canRunScan}
              className={cn(GHOST_CTA)}
            >
              Retry scan
            </button>
          </div>
        </AlertBanner>
      )}
    </div>
  );
}