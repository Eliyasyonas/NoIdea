"use client";

import type { ReactNode } from "react";
import type { Finding, Fix } from "@/lib/api";
import type { ProofPhase } from "@/lib/proof";
import { formatDateTime, formatTimeOfDay, shortId } from "@/lib/format";
import {
  displayServiceName,
  exposureOf,
  fixActionText,
  fixAcknowledgement,
  fixImpactWarning,
  socketLabel,
  whyItMatters,
  type VerificationComparison,
  type VerificationSide,
} from "@/lib/risk";
import {
  AlertBanner,
  cn,
  CopyId,
  Elapsed,
  ExposureBadge,
  SeverityBadge,
  Spinner,
} from "@/components/ui";
import { SocketFlow } from "@/components/socket-flow";
import { BeforeAfterChart } from "@/components/charts";
import {
  IconArrowRight,
  IconChat,
  IconCheck,
  IconEye,
  IconLock,
  IconRefresh,
  IconShieldCheck,
  IconX,
} from "@/components/icons";

export interface FixDetailViewProps {
  phase: ProofPhase;
  serverName: string;
  finding: Finding | null;
  groupListeners: Finding[];
  comparison: VerificationComparison | null;
  fix: Fix | null;
  fixError: string | null;
  verifyError: string | null;
  acknowledged: boolean;
  fixStartedAt: number | null;
  verifyStartedAt: number | null;
  verifyScanId: string | null;
  onAcknowledge: (checked: boolean) => void;
  onApprove: () => void;
  onCancelReview: () => void;
  onClose: () => void;
  onRetryFix: () => void;
  onRetryVerification: () => void;
  onAskRemains: () => void;
  onViewProof: () => void;
  onBack: () => void;
}

function Section({
  title,
  hint,
  children,
  tone = "default",
}: {
  title: string;
  hint?: string;
  children: ReactNode;
  tone?: "default" | "danger" | "safe";
}) {
  return (
    <section
      className={cn(
        "fix-section",
        tone === "danger" && "fix-section-danger",
        tone === "safe" && "fix-section-safe",
      )}
    >
      <h3 className="fix-section-title">{title}</h3>
      {hint ? <p className="fix-section-hint">{hint}</p> : null}
      {children}
    </section>
  );
}

function ProgressRow({
  state,
  title,
  children,
}: {
  state: "done" | "active" | "pending";
  title: string;
  children?: ReactNode;
}) {
  return (
    <li className={cn("progress-row", `progress-row-${state}`)}>
      <span className="progress-mark" aria-hidden="true">
        {state === "done" ? <IconCheck size={12} /> : null}
      </span>
      <span className="progress-body">
        <span className="progress-title">{title}</span>
        {children ? <span className="progress-detail">{children}</span> : null}
      </span>
      <span className="progress-state">
        {state === "done" ? "done" : state === "active" ? "running" : "waiting"}
      </span>
    </li>
  );
}

function SideCard({
  label,
  side,
  tone,
}: {
  label: string;
  side: VerificationSide;
  tone: "bad" | "good" | "neutral";
}) {
  const toneClass =
    tone === "bad"
      ? "border-[#ff5b3d]/30 bg-[#ff5b3d]/[0.05]"
      : tone === "good"
        ? "border-[#35e0b0]/30 bg-[#35e0b0]/[0.05]"
        : "border-white/10 bg-white/[0.02]";
  return (
    <div className={cn("rounded-xl border px-3.5 py-3", toneClass)}>
      <div className="text-[11.5px] font-semibold uppercase tracking-[0.14em] text-slate-500">
        {label}
      </div>
      <div className="mt-1.5 text-[14px] font-semibold text-white">
        {side.listeners.length === 0 ? (
          <span className="text-slate-500">No listener for this port in this scan.</span>
        ) : (
          <>
            {socketLabel(side.listeners[0])}
            {side.listeners.length > 1 ? (
              <span className="ml-1.5 text-[12px] font-normal text-slate-400">
                +{side.listeners.length - 1} more
              </span>
            ) : null}
          </>
        )}
      </div>
      <dl className="mt-2 grid gap-x-3 gap-y-1 text-[12.5px] sm:grid-cols-[92px_minmax(0,1fr)]">
        <dt className="text-slate-500">Severity</dt>
        <dd>
          <SeverityBadge severity={side.severity} />
        </dd>
        <dt className="text-slate-500">Exposure</dt>
        <dd>{side.exposure ? <ExposureBadge exposure={side.exposure} /> : "—"}</dd>
        <dt className="text-slate-500">Critical/High</dt>
        <dd className="text-slate-200">{side.criticalHigh}</dd>
        <dt className="text-slate-500">Finished</dt>
        <dd className="text-slate-300">{formatDateTime(side.finishedAt)}</dd>
      </dl>
    </div>
  );
}

const PHASE_TITLE: Record<ProofPhase, string> = {
  ready: "Fix detail",
  scanning: "Fix detail",
  "scan-complete": "Fix detail",
  "reviewing-fix": "Review the fix before approving",
  "fix-queued": "Fix queued",
  "fix-running": "Fix running",
  verifying: "Verification scan",
  verified: "Verified by rescan",
  "verification-failed": "Verification not confirmed",
  "fix-failed": "Fix did not complete",
  "scan-failed": "Fix detail",
};

/**
 * Full-page fix detail. Approval is reachable only from the button in this
 * view, and the acknowledgement starts unticked every time it opens.
 */
export function FixDetailView({
  phase,
  serverName,
  finding,
  groupListeners,
  comparison,
  fix,
  fixError,
  verifyError,
  acknowledged,
  fixStartedAt,
  verifyStartedAt,
  verifyScanId,
  onAcknowledge,
  onApprove,
  onCancelReview,
  onClose,
  onRetryFix,
  onRetryVerification,
  onAskRemains,
  onViewProof,
  onBack,
}: FixDetailViewProps) {
  const closable =
    phase === "reviewing-fix" ||
    phase === "fix-failed" ||
    phase === "verified" ||
    phase === "verification-failed";

  const dismiss = () => {
    if (phase === "reviewing-fix") onCancelReview();
    else if (closable) onClose();
  };

  const socket = finding ? socketLabel(finding) : "";
  const extraListeners = finding
    ? groupListeners.filter((item) => item.findingId !== finding.findingId)
    : [];

  let body: ReactNode = null;
  let footer: ReactNode = null;

  if (phase === "reviewing-fix" && finding) {
    body = (
      <div className="space-y-4">
        <Section
          title="What is wrong"
          hint="Read straight from this scan — nothing is inferred."
        >
          <div className="surface-inset px-4 py-3.5">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="text-[15px] font-semibold text-white">
                  {displayServiceName(finding.serviceName)}{" "}
                  <span className="font-mono text-[13px] font-medium text-[#ffb3a3]">{socket}</span>
                </div>
                <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                  <SeverityBadge severity={finding.severity} />
                  <ExposureBadge exposure={exposureOf(finding)} />
                </div>
              </div>
              <div className="text-right text-[12px] text-slate-500">
                <div>Finding ID</div>
                <CopyId id={finding.findingId} />
              </div>
            </div>
            <div className="mt-2.5 break-words font-mono text-[12.5px] text-slate-300">
              {finding.evidence}
            </div>
          </div>
          <SocketFlow
            exposure={exposureOf(finding)}
            serviceLabel={displayServiceName(finding.serviceName)}
            port={finding.port}
            protocol={finding.protocol}
          />
        </Section>

        <Section title="Why it matters">
          <p className="text-[13.5px] leading-relaxed text-slate-300">{whyItMatters(finding)}</p>
          {extraListeners.length > 0 ? (
            <p className="mt-2.5 rounded-xl border border-white/10 bg-white/[0.02] px-3.5 py-3 text-[12.5px] leading-relaxed text-slate-400">
              <span className="font-medium text-slate-200">
                {groupListeners.length} listeners share this port:{" "}
              </span>
              {groupListeners.map((item) => socketLabel(item)).join(" · ")}. The fixed Checker
              blocks port {finding.port}/{finding.protocol} once, which covers every listener; the
              verification rescan checks each one.
            </p>
          ) : null}
        </Section>

        <Section title="Exact action ARES will take" tone="danger">
          <div className="font-display text-[24px] font-bold leading-tight text-white">
            {fixActionText(finding)}
          </div>
          <dl className="mt-3 grid gap-x-3 gap-y-1.5 text-[13px] sm:grid-cols-[150px_minmax(0,1fr)]">
            <dt className="text-slate-500">Fixed Checker</dt>
            <dd className="font-mono text-slate-200">Checker-Fix-BlockPort</dd>
            <dt className="text-slate-500">Target server</dt>
            <dd className="text-slate-200">{serverName}</dd>
            <dt className="text-slate-500">Target socket</dt>
            <dd className="font-mono text-slate-200">
              port {finding.port}/{finding.protocol}
            </dd>
            <dt className="text-slate-500">Scope</dt>
            <dd className="text-slate-200">
              One inbound firewall rule for this port. No other port is touched.
            </dd>
            <dt className="text-slate-500">Effort</dt>
            <dd className="text-slate-200">One fixed Checker run — typically seconds.</dd>
          </dl>
          <div className="term mt-3">
            <div>
              <span className="term-key">checker </span>Checker-Fix-BlockPort
            </div>
            <div>
              <span className="term-key">server  </span>
              {serverName}
            </div>
            <div>
              <span className="term-key">action  </span>
              {fixActionText(finding)}
            </div>
            <div>
              <span className="term-key">scope   </span>port {finding.port}/{finding.protocol}
            </div>
            <div>
              <span className="term-key">verify  </span>automatic rescan when complete
            </div>
            <div>
              <span className="term-key">mode    </span>fixed contract — no raw shell
            </div>
          </div>
        </Section>

        <Section title="Consequences and warnings" tone="danger">
          <AlertBanner tone="warning">
            <span className="font-semibold">Risk warning.</span>{" "}
            {fixImpactWarning(finding, serverName)}
          </AlertBanner>
        </Section>

        <Section title="What ARES will not do">
          <ul className="space-y-2">
            {[
              "No arbitrary shell or untyped command is executed on the server.",
              "No AI-generated command is sent — the Checker contract is fixed.",
              `No other port or service is changed (only ${finding.port}/${finding.protocol}).`,
              "Nothing is claimed as fixed until a fresh scan proves it.",
            ].map((line) => (
              <li
                key={line}
                className="flex items-start gap-2 text-[13px] leading-snug text-slate-400"
              >
                <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full border border-white/15 text-slate-500">
                  <IconX size={10} />
                </span>
                <span>{line}</span>
              </li>
            ))}
          </ul>
        </Section>

        <Section title="Verification plan" tone="safe">
          <ol className="space-y-2">
            {[
              "ARES runs a fresh fixed Checker scan automatically as soon as the fix reports completed.",
              `Success is claimed only when that scan reports ${displayServiceName(finding.serviceName)} ${finding.port}/${finding.protocol} as Blocked by firewall, or a lower severity exactly as the backend reports.`,
              "A fix reporting completed is never treated as proof on its own.",
              "If the rescan does not confirm it, ARES says so and offers a retry scan.",
            ].map((line, index) => (
              <li
                key={line}
                className="flex items-start gap-2 text-[13px] leading-snug text-slate-300"
              >
                <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-[#35e0b0]/15 text-[#8ff3d7]">
                  <IconCheck size={11} />
                </span>
                <span>
                  <span className="sr-only">Step {index + 1}: </span>
                  {line}
                </span>
              </li>
            ))}
          </ol>
        </Section>

        {fixError ? (
          <AlertBanner tone="danger">
            <span className="font-semibold">The fix could not be started.</span> {fixError}
          </AlertBanner>
        ) : null}

        <Section title="Your approval" hint="Reset every time this page opens.">
          <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-white/12 bg-white/[0.02] px-3.5 py-3 text-[13.5px] leading-relaxed text-slate-200 transition-colors hover:border-white/20">
            <input
              type="checkbox"
              checked={acknowledged}
              onChange={(event) => onAcknowledge(event.target.checked)}
              className="mt-1 h-4 w-4 shrink-0 accent-[#ff5b3d]"
            />
            <span>{fixAcknowledgement(finding, serverName)}</span>
          </label>
        </Section>
      </div>
    );

    footer = (
      <div className="fix-foot">
        <div className="flex flex-wrap items-center justify-end gap-2.5">
          <button type="button" onClick={onCancelReview} className="btn-ghost">
            Cancel
          </button>
          <button
            type="button"
            onClick={onApprove}
            disabled={!acknowledged}
            title={
              acknowledged
                ? "Queue the fixed Checker and verify automatically"
                : "Tick the acknowledgement to enable approval"
            }
            className="btn-primary"
          >
            <IconShieldCheck size={16} />
            Approve and verify fix
          </button>
        </div>
        <p className="fix-foot-note">
          {acknowledged
            ? "Human approval required — this is your go-ahead for one fixed port block."
            : "Tick the acknowledgement to enable approval. Nothing runs until you approve."}
        </p>
      </div>
    );
  } else if (phase === "reviewing-fix") {
    body = (
      <AlertBanner tone="danger">
        The finding being reviewed is no longer available in this scan. Go back to the fixes list
        and choose a finding again.
      </AlertBanner>
    );
    footer = (
      <div className="fix-foot">
        <div className="flex justify-end">
          <button type="button" onClick={onCancelReview} className="btn-ghost">
            Back to fixes
          </button>
        </div>
      </div>
    );
  } else if (phase === "fix-queued" || phase === "fix-running") {
    const running = phase === "fix-running";
    body = (
      <div className="space-y-5">
        <div className="surface-inset flex flex-wrap items-center justify-between gap-3 px-4 py-3.5">
          <div className="flex items-center gap-3">
            <Spinner size={18} className="text-[#ff8a72]" />
            <div>
              <div className="text-[14px] font-semibold text-white">
                {running ? "Checker is applying the firewall rule" : "Fix queued for the Checker"}
              </div>
              <div className="text-[12.5px] text-slate-400">
                {finding ? `${displayServiceName(finding.serviceName)} · ${socket}` : serverName}
              </div>
            </div>
          </div>
          <div className="text-right">
            <div className="text-[11.5px] uppercase tracking-[0.12em] text-slate-500">Elapsed</div>
            {fixStartedAt !== null ? (
              <Elapsed since={fixStartedAt} className="font-mono text-[16px] text-slate-100" />
            ) : (
              <span className="font-mono text-slate-300">0s</span>
            )}
          </div>
        </div>

        <ol className="space-y-3.5">
          <ProgressRow state="done" title="Approval recorded">
            You approved {finding ? fixActionText(finding) : "the fix"} on {serverName}.
          </ProgressRow>
          <ProgressRow
            state={running ? "done" : "active"}
            title={running ? "Fix picked up" : "Fix queued"}
          >
            {fix ? (
              <>
                Fix {shortId(fix.fixId)} handed to fixed Checker Checker-Fix-BlockPort through AWS
                Systems Manager.
              </>
            ) : (
              "Handing the fix to fixed Checker Checker-Fix-BlockPort through AWS Systems Manager."
            )}
          </ProgressRow>
          <ProgressRow state={running ? "active" : "pending"} title="Firewall rule being applied">
            Checker-Fix-BlockPort is enforcing the block on the server.
          </ProgressRow>
          <ProgressRow state="pending" title="Verification rescan">
            Starts automatically the moment the fix reports completed — no action needed from you.
          </ProgressRow>
        </ol>

        {finding ? (
          <div>
            <div className="mb-2 text-[11.5px] font-semibold uppercase tracking-[0.14em] text-slate-500">
              Current recorded state (not yet verified)
            </div>
            <SocketFlow
              exposure={exposureOf(finding)}
              serviceLabel={displayServiceName(finding.serviceName)}
              port={finding.port}
              protocol={finding.protocol}
            />
          </div>
        ) : null}

        <div className="rounded-xl border border-white/10 bg-white/[0.02] px-3.5 py-3 text-[12.5px] leading-relaxed text-slate-400">
          Nothing is verified yet. The fix is only called verified when the automatic rescan reports
          the port Blocked by firewall.
        </div>
        {fix ? (
          <div className="flex items-center gap-2 text-[12.5px] text-slate-500">
            Fix ID <CopyId id={fix.fixId} />
          </div>
        ) : null}
      </div>
    );
    footer = (
      <div className="fix-foot fix-foot-locked">
        <IconLock size={14} className="shrink-0" />
        Working — approval controls are locked until this finishes.
      </div>
    );
  } else if (phase === "verifying") {
    body = (
      <div className="space-y-5">
        <div className="surface-inset flex flex-wrap items-center justify-between gap-3 px-4 py-3.5">
          <div className="flex items-center gap-3">
            <Spinner size={18} className="text-[#7fb8ff]" />
            <div>
              <div className="text-[14px] font-semibold text-white">
                Fresh verification scan running
              </div>
              <div className="text-[12.5px] text-slate-400">
                {finding ? `${displayServiceName(finding.serviceName)} · ${socket}` : serverName}
              </div>
            </div>
          </div>
          <div className="text-right">
            <div className="text-[11.5px] uppercase tracking-[0.12em] text-slate-500">Elapsed</div>
            {verifyStartedAt !== null ? (
              <Elapsed since={verifyStartedAt} className="font-mono text-[16px] text-slate-100" />
            ) : (
              <span className="font-mono text-slate-300">0s</span>
            )}
          </div>
        </div>

        <ol className="space-y-3.5">
          <ProgressRow state="done" title="Approval recorded" />
          <ProgressRow state="done" title="Fix completed">
            {fix
              ? `Checker-Fix-BlockPort reported completed (fix ${shortId(fix.fixId)}).`
              : "Checker-Fix-BlockPort reported completed."}{" "}
            A fix reporting completed is not proof — this rescan is.
          </ProgressRow>
          <ProgressRow state="active" title="Verification scan running">
            {verifyScanId
              ? `Fresh scan ${shortId(verifyScanId)} is re-reading listening services and firewall state.`
              : "Sending a fresh fixed Checker to re-read listening services and firewall state."}
          </ProgressRow>
          <ProgressRow state="pending" title="Verified by rescan">
            Claimed only if the new scan reports this port Blocked by firewall.
          </ProgressRow>
        </ol>

        {finding ? (
          <div>
            <div className="mb-2 text-[11.5px] font-semibold uppercase tracking-[0.14em] text-slate-500">
              Before the fix · from the previous scan
            </div>
            <SocketFlow
              exposure={exposureOf(finding)}
              serviceLabel={displayServiceName(finding.serviceName)}
              port={finding.port}
              protocol={finding.protocol}
            />
          </div>
        ) : null}
      </div>
    );
    footer = (
      <div className="fix-foot fix-foot-locked">
        <Spinner size={14} className="shrink-0 text-[#7fb8ff]" />
        Verification in progress — this closes into the proof automatically.
      </div>
    );
  } else if (phase === "verified") {
    const afterExposure = comparison?.after.exposure ?? "blocked";
    body = (
      <div className="space-y-5">
        <div className="flex flex-col items-center rounded-2xl border border-[#35e0b0]/25 bg-[#35e0b0]/[0.05] px-4 py-6 text-center">
          <span className="anim-pop flex h-16 w-16 items-center justify-center rounded-full border border-[#35e0b0]/50 bg-[#35e0b0]/12 text-[#8ff3d7]">
            <IconShieldCheck size={32} />
          </span>
          <div className="font-display mt-3 text-[22px] font-bold text-white">Verified by rescan</div>
          <p className="mt-1.5 max-w-sm text-[13.5px] leading-relaxed text-slate-300">
            The new scan reports{" "}
            <span className="font-semibold text-white">
              {finding
                ? `${displayServiceName(finding.serviceName)} ${socket}`
                : "the approved port"}
            </span>{" "}
            as <span className="font-semibold text-[#8ff3d7]">Blocked by firewall</span>.
          </p>
          <div className="mt-3 flex flex-wrap justify-center gap-1.5">
            <ExposureBadge exposure={afterExposure} />
            <span className="rounded-full border border-[#35e0b0]/40 bg-[#35e0b0]/10 px-2 py-0.5 text-[12px] font-medium text-[#8ff3d7]">
              Verified by rescan
            </span>
          </div>
        </div>

        {comparison ? (
          <Section
            title="Before / after"
            hint={`Scan finished ${formatTimeOfDay(comparison.before.finishedAt)} → ${formatTimeOfDay(comparison.after.finishedAt)}`}
          >
            <div className="grid items-stretch gap-2.5 sm:grid-cols-[1fr_auto_1fr] sm:items-center">
              <SideCard label="Before" side={comparison.before} tone="bad" />
              <div className="hidden justify-center text-[#8ff3d7] sm:flex">
                <IconArrowRight size={18} />
              </div>
              <SideCard label="After" side={comparison.after} tone="good" />
            </div>
            <div className="mt-3">
              <BeforeAfterChart comparison={comparison} />
            </div>
          </Section>
        ) : null}

        {fix ? (
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[12.5px] text-slate-500">
            <span className="inline-flex items-center gap-1.5">
              Fix ID <CopyId id={fix.fixId} />
            </span>
            {comparison ? (
              <span className="inline-flex items-center gap-1.5">
                Verification scan <CopyId id={comparison.after.scanId} />
              </span>
            ) : null}
          </div>
        ) : null}
      </div>
    );
    footer = (
      <div className="fix-foot">
        <div className="flex flex-wrap items-center justify-end gap-2.5">
          <button type="button" onClick={onAskRemains} className="btn-ghost">
            <IconChat size={15} />
            Ask ARES what remains
          </button>
          <button type="button" onClick={onViewProof} className="btn-verified">
            <IconEye size={15} />
            View verified proof
          </button>
        </div>
      </div>
    );
  } else if (phase === "verification-failed") {
    const reason =
      verifyError ??
      comparison?.reason ??
      "The verification scan did not report this port as blocked.";
    body = (
      <div className="space-y-5">
        <AlertBanner tone="warning">
          <div className="font-semibold text-[14.5px]">
            The fix completed, but the rescan did not confirm the block.
          </div>
          <p className="mt-1 text-[13px] leading-relaxed">{reason}</p>
        </AlertBanner>

        {comparison ? (
          <Section title="What the verification scan reported">
            <SideCard label="After · verification scan" side={comparison.after} tone="neutral" />
            <p className="mt-2.5 text-[12px] leading-relaxed text-slate-500">
              Verification scan {shortId(comparison.after.scanId)} finished{" "}
              {formatDateTime(comparison.after.finishedAt)}. Before scan was{" "}
              {shortId(comparison.before.scanId)}.
            </p>
          </Section>
        ) : null}

        <div className="rounded-xl border border-white/10 bg-white/[0.02] px-3.5 py-3 text-[12.5px] leading-relaxed text-slate-400">
          ARES only claims a fix is verified when a fresh scan reports{" "}
          <span className="font-mono text-slate-200">blocked = true</span>. Nothing here is claimed
          as verified. A retry scan is the safe next step — some firewall changes take a moment to
          show up.
        </div>
      </div>
    );
    footer = (
      <div className="fix-foot">
        <div className="flex flex-wrap items-center justify-end gap-2.5">
          <button type="button" onClick={onClose} className="btn-ghost">
            Back to result
          </button>
          <button type="button" onClick={onRetryVerification} className="btn-primary">
            <IconRefresh size={15} />
            Retry verification scan
          </button>
        </div>
      </div>
    );
  } else if (phase === "fix-failed") {
    const reason =
      fix?.errorMessage || fixError || "The Checker did not report a completed fix.";
    body = (
      <div className="space-y-5">
        <AlertBanner tone="danger">
          <div className="font-semibold text-[14.5px]">The fix did not complete.</div>
          <p className="mt-1 text-[13px] leading-relaxed">{reason}</p>
          <p className="mt-1.5 text-[12.5px] opacity-80">
            Nothing is claimed as fixed — the port stays as the last scan reported it.
          </p>
        </AlertBanner>

        {finding ? (
          <div className="surface-inset px-4 py-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-[14px] font-semibold text-white">
                {displayServiceName(finding.serviceName)}{" "}
                <span className="font-mono text-[13px] font-medium text-[#ffb3a3]">{socket}</span>
              </div>
              <SeverityBadge severity={finding.severity} />
            </div>
            <div className="mt-2 text-[12.5px] text-slate-400">
              Attempted action: {fixActionText(finding)} with fixed Checker
              Checker-Fix-BlockPort.
            </div>
          </div>
        ) : null}

        {fix ? (
          <div className="flex items-center gap-2 text-[12.5px] text-slate-500">
            Fix ID <CopyId id={fix.fixId} />
          </div>
        ) : null}

        <div className="rounded-xl border border-white/10 bg-white/[0.02] px-3.5 py-3 text-[12.5px] leading-relaxed text-slate-400">
          You can try the same fixed Checker again. It still requires your approval, and ARES will
          still verify the result with a fresh scan.
        </div>
      </div>
    );
    footer = (
      <div className="fix-foot">
        <div className="flex flex-wrap items-center justify-end gap-2.5">
          <button type="button" onClick={onClose} className="btn-ghost">
            Back to result
          </button>
          <button type="button" onClick={onRetryFix} className="btn-primary">
            <IconRefresh size={15} />
            Try again
          </button>
        </div>
      </div>
    );
  } else {
    body = (
      <AlertBanner tone="info" role="note">
        No fix is in progress or recorded for this finding right now.
      </AlertBanner>
    );
  }

  return (
    <div className="mx-auto w-full max-w-4xl space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <nav className="crumbs" aria-label="Breadcrumb">
          <button type="button" className="crumb" onClick={onBack}>
            Fixes
          </button>
          <span className="crumb-sep" aria-hidden="true">
            /
          </span>
          <span className="crumb-current" aria-current="page">
            Fix detail
          </span>
        </nav>
        {closable ? (
          <button type="button" onClick={dismiss} className="btn-ghost btn-ghost-sm">
            <IconX size={14} />
            {phase === "reviewing-fix" ? "Cancel" : "Close"}
          </button>
        ) : null}
      </div>

      <section className="surface fix-detail" aria-labelledby="fix-detail-title">
        <header className="fix-detail-head">
          <h2 id="fix-detail-title" className="fix-detail-title">
            {PHASE_TITLE[phase]}
          </h2>
          <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[12.5px] text-slate-500">
            <span>{serverName}</span>
            {finding ? (
              <>
                <span aria-hidden="true" className="text-slate-700">
                  ·
                </span>
                <span className="font-mono text-slate-300">{socket}</span>
              </>
            ) : null}
          </div>
        </header>
        <div className="fix-detail-body">{body}</div>
        {footer}
      </section>
    </div>
  );
}