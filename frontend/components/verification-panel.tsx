"use client";

import type { ProofPhase } from "@/lib/proof";
import { formatDateTime, shortId } from "@/lib/format";
import type {
  VerificationComparison,
  VerificationSide,
} from "@/lib/risk";
import {
  AlertBanner,
  cn,
  CopyId,
  ExposureBadge,
  SeverityBadge,
} from "@/components/ui";
import {
  IconArrowRight,
  IconChat,
  IconRadar,
  IconRefresh,
  IconShieldCheck,
} from "@/components/icons";

function SidePanel({
  label,
  side,
  serviceLabel,
  port,
  protocol,
  tone,
}: {
  label: string;
  side: VerificationSide;
  serviceLabel: string;
  port: number;
  protocol: string;
  tone: "before" | "after-good" | "after-bad";
}) {
  const toneClass =
    tone === "before"
      ? "border-[#ff5b3d]/25 bg-[#ff5b3d]/[0.04]"
      : tone === "after-good"
        ? "border-[#35e0b0]/30 bg-[#35e0b0]/[0.05]"
        : "border-[#f5b454]/30 bg-[#f5b454]/[0.04]";
  const labelColor =
    tone === "before"
      ? "text-[#ffb3a3]"
      : tone === "after-good"
        ? "text-[#8ff3d7]"
        : "text-[#ffd996]";
  return (
    <div className={cn("rounded-2xl border px-4 py-4", toneClass)}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span
          className={cn(
            "text-[11.5px] font-bold uppercase tracking-[0.16em]",
            labelColor,
          )}
        >
          {label}
        </span>
        <span className="inline-flex items-center gap-1.5 font-mono text-[12px] text-slate-400">
          scan {shortId(side.scanId)}
          <CopyId id={side.scanId} />
        </span>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <span className="font-display text-[22px] font-bold text-white">{serviceLabel}</span>
        <span className="font-mono text-[13.5px] text-slate-400">
          {port}/{protocol}
        </span>
      </div>

      <div className="mt-2 flex flex-wrap items-center gap-1.5">
        <SeverityBadge severity={side.severity} />
        {side.exposure ? (
          <ExposureBadge exposure={side.exposure} />
        ) : (
          <span className="rounded-full border border-white/10 bg-white/[0.03] px-2 py-0.5 text-[12px] text-slate-400">
            Listener not reported
          </span>
        )}
      </div>

      <div className="mt-3 space-y-1.5">
        {side.listeners.length === 0 ? (
          <div className="text-[12.5px] text-slate-500">
            No listener for this port in this scan.
          </div>
        ) : (
          side.listeners.map((listener) => (
            <div
              key={listener.findingId}
              className="flex flex-wrap items-center gap-2 text-[12.5px]"
            >
              <span className="font-mono text-slate-200">
                {listener.listenAddress.includes(":")
                  ? `[${listener.listenAddress}]:${port}/${protocol}`
                  : `${listener.listenAddress}:${port}/${protocol}`}
              </span>
              <ExposureBadge
                exposure={
                  listener.blocked
                    ? "blocked"
                    : listener.listenAddress === "0.0.0.0" ||
                        listener.listenAddress === "::" ||
                        listener.listenAddress === "*"
                      ? "public"
                      : listener.listenAddress.startsWith("127.") ||
                          listener.listenAddress === "::1" ||
                          listener.listenAddress === "localhost"
                        ? "loopback"
                        : "private"
                }
              />
            </div>
          ))
        )}
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-1.5 border-t border-white/[0.07] pt-2.5 text-[12px] text-slate-400">
        <span>
          Critical / High in group:{" "}
          <span className="font-mono text-slate-200">{side.criticalHigh}</span>
        </span>
        <span>Finished {formatDateTime(side.finishedAt)}</span>
      </div>
    </div>
  );
}

function DeltaStat({
  label,
  before,
  after,
  goodWhenLower,
}: {
  label: string;
  before: number;
  after: number;
  goodWhenLower: boolean;
}) {
  const improved = goodWhenLower ? after < before : after > before;
  const unchanged = before === after;
  return (
    <div className="surface-inset flex items-center justify-between gap-3 px-3.5 py-3">
      <span className="text-[12px] font-semibold uppercase tracking-[0.1em] text-slate-500">
        {label}
      </span>
      <span className="inline-flex items-center gap-2 font-mono text-[15px]">
        <span className="text-[#ffb3a3]">{before}</span>
        <IconArrowRight size={13} className="text-slate-600" />
        <span
          className={cn(
            unchanged
              ? "text-slate-300"
              : improved
                ? "text-[#8ff3d7]"
                : "text-[#ffd996]",
          )}
        >
          {after}
        </span>
      </span>
    </div>
  );
}

interface VerificationPanelProps {
  comparison: VerificationComparison;
  phase: ProofPhase;
  verifyError: string | null;
  canRunScan: boolean;
  runDisabledReason: string | null;
  onRunScan: () => void;
  onRetryVerification: () => void;
  onAskRemains: () => void;
}

export function VerificationPanel({
  comparison,
  phase,
  verifyError,
  canRunScan,
  runDisabledReason,
  onRunScan,
  onRetryVerification,
  onAskRemains,
}: VerificationPanelProps) {
  const verified = phase === "verified";
  const afterGood = verified;
  const reason =
    verifyError ??
    comparison.reason ??
    "The verification scan did not report this port as blocked.";

  return (
    <section
      id="verification"
      className={cn(
        "surface verify-panel relative scroll-mt-24 overflow-hidden px-5 py-6 sm:px-7",
        verified ? "verified border-[#35e0b0]/25" : "border-[#f5b454]/25",
      )}
      aria-label="Before and after verification"
    >
      <span
        aria-hidden="true"
        className={cn(
          "absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r to-transparent",
          verified
            ? "from-[#35e0b0] via-[#5cf0c5]"
            : "from-[#f5b454] via-[#ffd996]",
        )}
      />

      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div
            className={cn(
              "flex items-center gap-2 text-[12px] font-semibold uppercase tracking-[0.16em]",
              verified ? "text-[#8ff3d7]" : "text-[#ffd996]",
            )}
          >
            <IconShieldCheck size={14} />
            Before / after verification
          </div>
          <h2 className="font-display mt-2 max-w-2xl text-[24px] font-bold leading-tight text-white sm:text-[28px]">
            {verified
              ? `${comparison.serviceLabel} ${comparison.port}/${comparison.protocol} is now Blocked by firewall.`
              : `The rescan did not confirm the block on ${comparison.port}/${comparison.protocol}.`}
          </h2>
          <p className="mt-2 max-w-2xl text-[13.5px] leading-relaxed text-slate-400">
            {verified
              ? "Proof comes from a fresh scan, not from the fix response. ARES started the verification scan automatically after the fix reported completed."
              : "The fix reported completed, but ARES only claims a block when a new scan reports the port Blocked by firewall."}
          </p>
        </div>
        <span
          className={cn(
            "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[12px] font-semibold",
            verified
              ? "border-[#35e0b0]/45 bg-[#35e0b0]/10 text-[#8ff3d7]"
              : "border-[#f5b454]/45 bg-[#f5b454]/10 text-[#ffd996]",
          )}
        >
          <span
            className={cn(
              "h-1.5 w-1.5 rounded-full",
              verified ? "bg-[#35e0b0]" : "bg-[#f5b454]",
            )}
          />
          {verified ? "Verified by rescan" : "Not confirmed"}
        </span>
      </div>

      {!verified && (
        <div className="mt-4">
          <AlertBanner tone="warning">
            <span className="font-semibold">Why this isn’t verified:</span> {reason} You can
            retry the verification scan without redoing the fix.
          </AlertBanner>
        </div>
      )}

      <div className="mt-5 grid items-stretch gap-3 lg:grid-cols-[minmax(0,1fr)_44px_minmax(0,1fr)]">
        <SidePanel
          label="Before"
          side={comparison.before}
          serviceLabel={comparison.serviceLabel}
          port={comparison.port}
          protocol={comparison.protocol}
          tone="before"
        />
        <div className="relative hidden items-center justify-center lg:flex" aria-hidden="true">
          <span
            className={cn(
              "verify-divider absolute bottom-4 left-1/2 top-4 w-[2px] -translate-x-1/2 rounded-full",
              verified ? "bg-gradient-to-b from-[#ff5b3d] to-[#35e0b0]" : "bg-white/10",
            )}
          />
          <span
            className={cn(
              "relative flex h-8 w-8 items-center justify-center rounded-full border bg-[#0a0f16]",
              verified
                ? "border-[#35e0b0]/45 text-[#8ff3d7]"
                : "border-white/15 text-slate-400",
            )}
          >
            <IconArrowRight size={15} />
          </span>
        </div>
        <div className="flex justify-center py-0.5 lg:hidden" aria-hidden="true">
          <span
            className={cn(
              "flex h-7 w-7 rotate-90 items-center justify-center rounded-full border bg-[#0a0f16]",
              verified
                ? "border-[#35e0b0]/45 text-[#8ff3d7]"
                : "border-white/15 text-slate-400",
            )}
          >
            <IconArrowRight size={14} />
          </span>
        </div>
        <SidePanel
          label="After"
          side={comparison.after}
          serviceLabel={comparison.serviceLabel}
          port={comparison.port}
          protocol={comparison.protocol}
          tone={afterGood ? "after-good" : "after-bad"}
        />
      </div>

      <div className="mt-3 grid gap-2.5 sm:grid-cols-3">
        <DeltaStat
          label="Critical / High unblocked"
          before={comparison.scanSummaryBefore.criticalHighUnblocked}
          after={comparison.scanSummaryAfter.criticalHighUnblocked}
          goodWhenLower
        />
        <DeltaStat
          label="Public listeners"
          before={comparison.scanSummaryBefore.publicListeners}
          after={comparison.scanSummaryAfter.publicListeners}
          goodWhenLower
        />
        <DeltaStat
          label="Blocked by firewall"
          before={comparison.scanSummaryBefore.blockedByFirewall}
          after={comparison.scanSummaryAfter.blockedByFirewall}
          goodWhenLower={false}
        />
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-[12px] text-slate-500">
        <span>
          Before scan <span className="font-mono text-slate-300">{shortId(comparison.before.scanId)}</span>{" "}
          · {formatDateTime(comparison.before.finishedAt)}
        </span>
        <span>
          After scan <span className="font-mono text-slate-300">{shortId(comparison.after.scanId)}</span>{" "}
          · {formatDateTime(comparison.after.finishedAt)}
        </span>
      </div>

      <div className="mt-5 flex flex-wrap items-center gap-2.5">
        {verified ? (
          <>
            <button
              type="button"
              onClick={onRunScan}
              disabled={!canRunScan}
              title={canRunScan ? undefined : (runDisabledReason ?? undefined)}
              className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#35e0b0] px-4 py-2.5 text-[14px] font-semibold text-[#032018] transition-colors hover:bg-[#5cf0c5] disabled:cursor-not-allowed disabled:bg-white/[0.06] disabled:text-slate-500"
            >
              <IconRadar size={15} />
              Run another scan
            </button>
            <button
              type="button"
              onClick={onAskRemains}
              className="inline-flex items-center justify-center gap-2 rounded-lg border border-white/10 bg-white/[0.03] px-4 py-2.5 text-[14px] font-medium text-slate-200 transition-colors hover:border-white/20 hover:text-white"
            >
              <IconChat size={15} />
              Ask ARES what remains
            </button>
          </>
        ) : (
          <>
            <button
              type="button"
              onClick={onRetryVerification}
              className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#ff5b3d] px-4 py-2.5 text-[14px] font-semibold text-[#190604] transition-colors hover:bg-[#ff7057]"
            >
              <IconRefresh size={15} />
              Retry verification scan
            </button>
            <button
              type="button"
              onClick={onRunScan}
              disabled={!canRunScan}
              title={canRunScan ? undefined : (runDisabledReason ?? undefined)}
              className="inline-flex items-center justify-center gap-2 rounded-lg border border-white/10 bg-white/[0.03] px-4 py-2.5 text-[14px] font-medium text-slate-200 transition-colors hover:border-white/20 hover:text-white disabled:cursor-not-allowed disabled:opacity-50"
            >
              <IconRadar size={15} />
              Run another scan
            </button>
            <button
              type="button"
              onClick={onAskRemains}
              className="inline-flex items-center justify-center gap-2 rounded-lg border border-white/10 bg-white/[0.03] px-4 py-2.5 text-[14px] font-medium text-slate-200 transition-colors hover:border-white/20 hover:text-white"
            >
              <IconChat size={15} />
              Ask ARES what remains
            </button>
          </>
        )}
      </div>
      {verified && !canRunScan && runDisabledReason && (
        <p className="mt-2 text-[12.5px] text-[#ffd996]">{runDisabledReason}</p>
      )}
    </section>
  );
}
