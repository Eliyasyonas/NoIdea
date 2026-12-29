"use client";

import { useEffect, useState } from "react";
import type { AiOverview, Finding, Scan } from "@/lib/api";
import { formatDateTime, shortId } from "@/lib/format";
import {
  canOfferFix,
  displayServiceName,
  findingTitle,
  fixActionText,
  socketLabel,
  sortFindings,
  type RiskSummary,
  type Verdict,
} from "@/lib/risk";
import { AlertBanner, cn, CopyId, SeverityBadge } from "@/components/ui";
import { AiInline, AiText } from "@/components/ai-text";
import { AresOrb } from "@/components/ai-orb";
import {
  IconAlert,
  IconArrowRight,
  IconCheckCircle,
  IconRefresh,
  IconShieldCheck,
  IconSparkles,
} from "@/components/icons";

export type AiReviewState =
  | { kind: "idle" }
  | { kind: "loading"; scanId: string }
  | { kind: "ready"; scanId: string; data: AiOverview }
  | { kind: "error"; scanId: string; message: string };

interface AiReviewProps {
  scan: Scan | null;
  scanning: boolean;
  state: AiReviewState;
  findings: Finding[];
  verdict: Verdict | null;
  summary: RiskSummary;
  headline: string;
  onRetry: () => void;
  onRegenerate: () => void;
  onInspectFinding: (findingId: string) => void;
  onReviewFix: (finding: Finding) => void;
}

const SMALL_PRIMARY =
  "inline-flex items-center gap-1.5 rounded-lg bg-[#ff5b3d] px-3 py-1.5 text-[12.5px] font-semibold text-[#190604] transition-colors hover:bg-[#ff7057] disabled:cursor-not-allowed disabled:bg-white/[0.06] disabled:text-slate-500";

const SMALL_GHOST =
  "inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.03] px-3 py-1.5 text-[12.5px] font-medium text-slate-300 transition-colors hover:border-white/20 hover:text-white disabled:cursor-not-allowed disabled:opacity-50";

function Shell({
  children,
  headerRight,
  thinking = false,
}: {
  children: React.ReactNode;
  headerRight?: React.ReactNode;
  thinking?: boolean;
}) {
  return (
    <section
      id="ai-review"
      className={cn("surface ai-shell px-5 py-5 sm:px-6", thinking && "ai-shell-thinking")}
      aria-label="AI security review"
    >
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <AresOrb size={34} thinking={thinking} />
          <div>
            <div className="flex items-center gap-2 text-[12px] font-semibold uppercase tracking-[0.16em] text-slate-500">
              <IconSparkles size={14} className="text-[#b3d4ff]" />
              AI security review
            </div>
            <div className="mt-0.5 text-[13px] text-slate-400">
              AI explains. Rules classify. You approve.
            </div>
          </div>
        </div>
        {headerRight}
      </div>
      {children}
    </section>
  );
}

function SourceBadge({ data }: { data: AiOverview }) {
  const isAi = data.source === "gemini";
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[12px] font-medium",
        isAi
          ? "border-[#5aa7ff]/35 bg-[#5aa7ff]/10 text-[#b3d4ff]"
          : "border-[#f5b454]/40 bg-[#f5b454]/10 text-[#ffd996]",
      )}
    >
      <span className={cn("h-1.5 w-1.5 rounded-full", isAi ? "bg-[#5aa7ff]" : "bg-[#f5b454]")} />
      {isAi
        ? data.cached
          ? "AI explanation · cached"
          : "AI explanation"
        : "Rule-based summary · AI unavailable"}
    </span>
  );
}

function FindingRef({
  finding,
  findingId,
  onInspect,
}: {
  finding: Finding | null;
  findingId: string;
  onInspect: (findingId: string) => void;
}) {
  if (!finding) {
    return (
      <span className="inline-flex items-center gap-1.5 text-[12px] text-slate-500">
        <IconAlert size={12} />
        Referenced finding {shortId(findingId)} is not in this scan
      </span>
    );
  }
  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      <SeverityBadge severity={finding.severity} />
      <button
        type="button"
        onClick={() => onInspect(finding.findingId)}
        className="inline-flex items-center gap-1 text-[12.5px] font-medium text-slate-200 underline decoration-white/20 underline-offset-4 transition-colors hover:text-white hover:decoration-white/60"
      >
        {displayServiceName(finding.serviceName)} · {socketLabel(finding)}
        <IconArrowRight size={12} />
      </button>
    </span>
  );
}

const LOADING_STEPS = [
  "Reading the exact scan evidence",
  "Ranking real findings by severity",
  "Writing a plain-English explanation",
];

function LoadingReview() {
  const [stepIndex, setStepIndex] = useState(0);

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const id = window.setInterval(
      () => setStepIndex((value) => (value + 1) % LOADING_STEPS.length),
      1900,
    );
    return () => window.clearInterval(id);
  }, []);

  return (
    <div aria-busy="true">
      <div className="surface-inset flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3 text-[13px] text-slate-300">
        <span className="inline-flex items-center gap-2 text-[#b3d4ff]">
          <IconSparkles size={15} />
          Working on the review
          <span className="typing-dots inline-flex items-center gap-1 pl-1" aria-hidden="true">
            <span className="typing-dot" />
            <span className="typing-dot" />
            <span className="typing-dot" />
          </span>
        </span>
        <span aria-hidden="true" className="text-slate-700">→</span>
        <span className="text-slate-400">{LOADING_STEPS[stepIndex]}</span>
      </div>
      <div className="mt-4 space-y-3">
        <div className="skeleton h-6 w-2/3" />
        <div className="skeleton h-4 w-full" />
        <div className="skeleton h-4 w-11/12" />
        <div className="skeleton h-4 w-4/5" />
      </div>
      <div className="mt-5 grid gap-3 sm:grid-cols-2">
        {[0, 1].map((item) => (
          <div key={item} className="rounded-xl border border-white/[0.06] bg-white/[0.015] px-4 py-4">
            <div className="skeleton h-5 w-1/2" />
            <div className="skeleton mt-3 h-3.5 w-full" />
            <div className="skeleton mt-2 h-3.5 w-10/12" />
            <div className="skeleton mt-4 h-7 w-32" />
          </div>
        ))}
      </div>
      <p className="mt-4 text-[12.5px] text-slate-500">
        Your scan findings, fixes and verification stay fully usable while the AI review loads.
      </p>
    </div>
  );
}

function FallbackReview({
  message,
  scan,
  findings,
  verdict,
  summary,
  headline,
  onRetry,
  onInspectFinding,
  onReviewFix,
}: {
  message: string;
  scan: Scan;
  findings: Finding[];
  verdict: Verdict | null;
  summary: RiskSummary;
  headline: string;
  onRetry: () => void;
  onInspectFinding: (findingId: string) => void;
  onReviewFix: (finding: Finding) => void;
}) {
  const top = sortFindings(findings.filter((finding) => !finding.blocked)).slice(0, 3);
  const fixablePriority = top.find(canOfferFix) ?? null;
  return (
    <div>
      <AlertBanner tone="warning">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span>
            <span className="font-semibold">The AI explanation didn’t load.</span> {message}
          </span>
          <button type="button" onClick={onRetry} className={SMALL_GHOST}>
            <IconRefresh size={13} />
            Try AI again
          </button>
        </div>
        <p className="mt-1.5 text-[12.5px] opacity-80">
          The scan itself succeeded. Below is a clearly labelled summary computed from the
          deterministic rules — not AI text.
        </p>
      </AlertBanner>

      <div className="mt-4 rounded-2xl border border-white/10 bg-white/[0.02] px-4 py-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-[12px] font-semibold uppercase tracking-[0.14em] text-slate-400">
            <IconAlert size={14} className="text-[#f5b454]" />
            Rule-based summary
          </div>
          <span className="font-mono text-[12px] text-slate-500">
            scan {shortId(scan.scanId)} · {formatDateTime(scan.finishedAt)}
          </span>
        </div>
        <h3 className="font-display mt-3 text-[20px] font-bold leading-snug text-white">
          {headline || "Scan completed."}
        </h3>
        <p className="mt-2 text-[14px] leading-relaxed text-slate-300">
          {findings.length === 0
            ? "The fixed Checker returned zero findings. Nothing is publicly exposed in this scan and nothing was changed on the server."
            : `${summary.total} ${summary.total === 1 ? "finding" : "findings"} reported. ${summary.criticalHighUnblocked} unblocked critical/high, ${summary.publicListeners} public ${summary.publicListeners === 1 ? "listener" : "listeners"}, ${summary.blockedByFirewall} blocked by firewall, ${summary.pendingFixes} ${summary.pendingFixes === 1 ? "fix" : "fixes"} waiting for your approval.`}{" "}
          {verdict ? `Verdict: ${verdict.label}.` : ""}
        </p>
        {top.length > 0 && (
          <div className="mt-4">
            <div className="text-[11.5px] font-semibold uppercase tracking-[0.12em] text-slate-500">
              Top unblocked findings
            </div>
            <ul className="mt-2 space-y-2">
              {top.map((finding) => (
                <li
                  key={finding.findingId}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-white/[0.06] bg-[#05080d]/60 px-3 py-2"
                >
                  <span className="inline-flex flex-wrap items-center gap-2 text-[13px] text-slate-200">
                    <SeverityBadge severity={finding.severity} />
                    {findingTitle(finding)}
                  </span>
                  <button
                    type="button"
                    onClick={() => onInspectFinding(finding.findingId)}
                    className={SMALL_GHOST}
                  >
                    View finding
                    <IconArrowRight size={12} />
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}
        <div className="mt-4 flex flex-wrap items-center gap-2.5">
          {fixablePriority && (
            <button
              type="button"
              onClick={() => onReviewFix(fixablePriority)}
              className={SMALL_PRIMARY}
            >
              <IconShieldCheck size={14} />
              Review fix · {fixActionText(fixablePriority)}
            </button>
          )}
          <button
            type="button"
            onClick={onRetry}
            className={SMALL_GHOST}
          >
            <IconRefresh size={13} />
            Try AI again
          </button>
        </div>
      </div>
    </div>
  );
}

export function AiReview({
  scan,
  scanning,
  state,
  findings,
  verdict,
  summary,
  headline,
  onRetry,
  onRegenerate,
  onInspectFinding,
  onReviewFix,
}: AiReviewProps) {
  if (scanning) {
    return (
      <Shell>
        <div className="surface-inset px-4 py-5 text-[13.5px] text-slate-400">
          Waiting for the scan to finish. ARES asks the AI for a review automatically once there
          is an exact scan to explain.
        </div>
      </Shell>
    );
  }

  if (!scan) {
    return (
      <Shell>
        <div className="surface-inset px-4 py-5 text-[13.5px] text-slate-400">
          No usable scan yet. After a scan completes, ARES requests a structured AI review
          grounded in that exact scan. AI explains; deterministic rules still classify every
          finding.
        </div>
      </Shell>
    );
  }

  if (state.kind === "loading") {
    return (
      <Shell thinking>
        <LoadingReview />
      </Shell>
    );
  }

  if (state.kind === "error") {
    return (
      <Shell>
        <FallbackReview
          message={state.message}
          scan={scan}
          findings={findings}
          verdict={verdict}
          summary={summary}
          headline={headline}
          onRetry={onRetry}
          onInspectFinding={onInspectFinding}
          onReviewFix={onReviewFix}
        />
      </Shell>
    );
  }

  if (state.kind !== "ready") {
    return (
      <Shell>
        <div className="surface-inset flex flex-wrap items-center justify-between gap-3 px-4 py-5 text-[13.5px] text-slate-400">
          <span>No AI review has been requested for this scan yet.</span>
          <button type="button" onClick={onRetry} className={SMALL_GHOST}>
            <IconSparkles size={13} />
            Request AI review
          </button>
        </div>
      </Shell>
    );
  }

  const { data } = state;
  const byId = new Map(findings.map((finding) => [finding.findingId, finding]));

  return (
    <Shell
      headerRight={
        <div className="flex flex-wrap items-center gap-2">
          <SourceBadge data={data} />
          <button
            type="button"
            onClick={onRegenerate}
            title="Ask the backend to regenerate the overview for this exact scan (cached results are reused unless refreshed)."
            className={SMALL_GHOST}
          >
            <IconRefresh size={13} />
            Regenerate
          </button>
        </div>
      }
    >
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[12.5px] text-slate-500">
        <span className="inline-flex items-center gap-1.5">
          Scan <CopyId id={scan.scanId} />
        </span>
        <span aria-hidden="true" className="text-slate-700">·</span>
        <span>Generated {formatDateTime(data.generatedAt)}</span>
        <span aria-hidden="true" className="text-slate-700">·</span>
        <span>
          Rule risk level:{" "}
          <span className="font-mono uppercase text-slate-300">{data.riskLevel || "info"}</span>
        </span>
      </div>

      <h3 className="font-display mt-3 text-[21px] font-bold leading-snug text-white sm:text-[24px]">
        <AiInline text={data.headline} />
      </h3>
      <AiText
        text={data.summary}
        className="mt-2 max-w-3xl text-[14.5px] leading-relaxed text-slate-300"
      />

      {data.topRisks.length > 0 && (
        <div className="mt-5">
          <div className="text-[11.5px] font-semibold uppercase tracking-[0.14em] text-slate-500">
            Top risks
          </div>
          <div className="mt-2.5 grid gap-3 sm:grid-cols-2">
            {data.topRisks.map((risk) => {
              const finding = byId.get(risk.findingId) ?? null;
              return (
                <article
                  key={risk.findingId}
                  className="rounded-2xl border border-white/[0.08] bg-white/[0.02] px-4 py-4"
                >
                  <h4 className="text-[15px] font-semibold leading-snug text-white">
                    <AiInline text={risk.title} />
                  </h4>
                  <AiText
                    text={risk.whyItMatters}
                    dense
                    className="mt-2 text-[13.5px] leading-relaxed text-slate-300"
                  />
                  <div className="mt-2 text-[13px] leading-relaxed text-slate-400">
                    <span className="font-medium text-slate-300">Business impact: </span>
                    <AiInline text={risk.businessImpact} />
                  </div>
                  <div className="mt-3 border-t border-white/[0.06] pt-3">
                    <FindingRef
                      finding={finding}
                      findingId={risk.findingId}
                      onInspect={onInspectFinding}
                    />
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      )}

      <div className="mt-5 grid gap-5 lg:grid-cols-2">
        {data.fixFirst.length > 0 && (
          <div>
            <div className="text-[11.5px] font-semibold uppercase tracking-[0.14em] text-slate-500">
              Fix first
            </div>
            <ol className="mt-2.5 space-y-2.5">
              {data.fixFirst.map((item, index) => {
                const finding = byId.get(item.findingId) ?? null;
                const fixable = finding !== null && canOfferFix(finding);
                return (
                  <li
                    key={`${item.findingId}-${index}`}
                    className="rounded-xl border border-white/[0.07] bg-[#05080d]/60 px-3.5 py-3"
                  >
                    <div className="flex items-start gap-2.5">
                      <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-[#ff8a72]/50 bg-[#ff5b3d]/10 font-mono text-[11px] text-[#ffb3a3]">
                        {index + 1}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="text-[13.5px] font-medium leading-snug text-slate-100">
                          <AiInline text={item.action} />
                        </div>
                        <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[12px] text-slate-400">
                          {item.fixType && (
                            <span className="rounded-md border border-white/10 bg-white/[0.04] px-1.5 py-0.5 font-mono text-[11.5px]">
                              {item.fixType}
                            </span>
                          )}
                          <span>
                            Effort: <AiInline text={item.effort} />
                          </span>
                          {finding && (
                            <button
                              type="button"
                              onClick={() => onInspectFinding(finding.findingId)}
                              className="underline decoration-white/20 underline-offset-4 hover:text-white"
                            >
                              {displayServiceName(finding.serviceName)} · {socketLabel(finding)}
                            </button>
                          )}
                        </div>
                        <div className="mt-2.5 flex flex-wrap gap-2">
                          {fixable && (
                            <button
                              type="button"
                              onClick={() => onReviewFix(finding)}
                              className={SMALL_PRIMARY}
                            >
                              <IconShieldCheck size={13} />
                              Review fix
                            </button>
                          )}
                          {finding && (
                            <button
                              type="button"
                              onClick={() => onInspectFinding(finding.findingId)}
                              className={SMALL_GHOST}
                            >
                              View finding
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ol>
          </div>
        )}

        <div className="space-y-5">
          {data.positiveSignals.length > 0 && (
            <div>
              <div className="text-[11.5px] font-semibold uppercase tracking-[0.14em] text-slate-500">
                Positive signals
              </div>
              <ul className="mt-2.5 space-y-2">
                {data.positiveSignals.map((signal, index) => (
                  <li
                    key={`${signal}-${index}`}
                    className="flex items-start gap-2 text-[13.5px] leading-relaxed text-slate-300"
                  >
                    <IconCheckCircle size={15} className="mt-0.5 shrink-0 text-[#35e0b0]" />
                    <span>
                      <AiInline text={signal} />
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {data.nextSteps.length > 0 && (
            <div>
              <div className="text-[11.5px] font-semibold uppercase tracking-[0.14em] text-slate-500">
                Next steps
              </div>
              <ol className="mt-2.5 list-decimal space-y-1.5 pl-5 text-[13.5px] leading-relaxed text-slate-300 marker:text-slate-500">
                {data.nextSteps.map((step, index) => (
                  <li key={`${step}-${index}`}>
                    <AiInline text={step} />
                  </li>
                ))}
              </ol>
            </div>
          )}
        </div>
      </div>

      {data.limitations.length > 0 && (
        <div className="mt-5 rounded-xl border border-white/[0.07] bg-white/[0.02] px-4 py-3">
          <div className="text-[11.5px] font-semibold uppercase tracking-[0.14em] text-slate-500">
            Limitations
          </div>
          <ul className="mt-1.5 list-disc space-y-1 pl-5 text-[12.5px] leading-relaxed text-slate-400">
            {data.limitations.map((item, index) => (
              <li key={`${item}-${index}`}>
                <AiInline text={item} />
              </li>
            ))}
          </ul>
        </div>
      )}

      {data.source !== "gemini" && (
        <p className="mt-4 text-[12.5px] leading-relaxed text-slate-500">
          AI didn’t contribute to this overview — the backend returned its deterministic
          rule-based summary instead. Findings and fixes are unaffected.
        </p>
      )}
      {data.source === "gemini" && (
        <p className="mt-4 text-[12.5px] leading-relaxed text-slate-500">
          AI explains the evidence from this exact scan. It cannot run commands, choose fixes or
          approve anything — you do.
        </p>
      )}
    </Shell>
  );
}
