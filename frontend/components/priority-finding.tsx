"use client";

import type { Finding } from "@/lib/api";
import {
  exposureOf,
  fixActionText,
  fixEligibilityNote,
  fixImpactWarning,
  groupSocketText,
  socketLabel,
  whyItMatters,
  type FindingGroup,
} from "@/lib/risk";
import {
  AlertBanner,
  cn,
  CopyId,
  ExposureBadge,
  SeverityBadge,
} from "@/components/ui";
import { SocketFlow } from "@/components/socket-flow";
import {
  IconAlert,
  IconChat,
  IconFlame,
  IconShieldCheck,
  IconTerminal,
} from "@/components/icons";

interface PriorityFindingProps {
  group: FindingGroup;
  serverName: string;
  busy: boolean;
  busyReason: string | null;
  onReviewFix: (finding: Finding) => void;
  onAskWhy: (finding: Finding) => void;
}

export function PriorityFinding({
  group,
  serverName,
  busy,
  busyReason,
  onReviewFix,
  onAskWhy,
}: PriorityFindingProps) {
  const primary = group.primary;
  const fixTarget = group.fixTarget;
  const grouped = group.findings.length > 1;
  const eligibilityNote = fixTarget ? null : fixEligibilityNote(primary);

  return (
    <section className="surface relative overflow-hidden px-5 py-6 sm:px-7">
      <span
        aria-hidden="true"
        className="absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-[#ff5b3d] via-[#ff8a72] to-transparent"
      />
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <div className="flex items-center gap-2 text-[12px] font-semibold uppercase tracking-[0.18em] text-[#ff9a83]">
            <IconFlame size={14} />
            Priority finding
          </div>
          <h2 className="font-display mt-2 flex flex-wrap items-baseline gap-x-3 gap-y-1 text-[28px] font-bold leading-tight text-white sm:text-[34px]">
            {group.serviceLabel}
            <span className="font-mono text-[15px] font-medium tracking-normal text-[#ffb3a3] sm:text-[17px]">
              {groupSocketText(group)}
            </span>
          </h2>
          <div className="mt-2.5 flex flex-wrap items-center gap-2">
            <SeverityBadge severity={group.maxSeverity} />
            <ExposureBadge exposure={group.exposure} />
            {grouped && (
              <span className="rounded-full border border-white/10 bg-white/[0.04] px-2 py-0.5 text-[12px] text-slate-300">
                {group.findings.length} listeners grouped
              </span>
            )}
            <span className="rounded-full border border-white/10 bg-white/[0.04] px-2 py-0.5 text-[12px] text-slate-400">
              {exposureOf(primary) === "public" ? "Reachable from the internet" : "Needs review"}
            </span>
          </div>
        </div>
        <div className="surface-inset px-3.5 py-2.5 text-right">
          <div className="text-[11.5px] font-semibold uppercase tracking-[0.12em] text-slate-500">
            Risk score driver
          </div>
          <div className="mt-0.5 font-mono text-[12.5px] text-slate-300">
            deterministic rule · {group.maxSeverity}
          </div>
        </div>
      </div>

      <div className="mt-5 grid gap-5 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
        <div className="min-w-0 space-y-4">
          <div className="surface-inset px-4 py-3">
            <div className="text-[11.5px] font-semibold uppercase tracking-[0.12em] text-slate-500">
              Evidence
            </div>
            <div className="mt-1 break-words font-mono text-[13px] text-slate-200">
              {primary.evidence}
            </div>
          </div>
          <div>
            <div className="text-[11.5px] font-semibold uppercase tracking-[0.12em] text-slate-500">
              Why it matters
            </div>
            <p className="mt-1.5 text-[14.5px] leading-relaxed text-slate-300">
              {whyItMatters(primary)}
            </p>
          </div>

          <div>
            <div className="mb-2 text-[11.5px] font-semibold uppercase tracking-[0.12em] text-slate-500">
              Network path
            </div>
            <SocketFlow
              exposure={group.exposure}
              serviceLabel={group.serviceLabel}
              port={group.port}
              protocol={group.protocol}
            />
          </div>

          {grouped && (
            <div className="surface-inset px-4 py-3">
              <div className="text-[11.5px] font-semibold uppercase tracking-[0.12em] text-slate-500">
                Listeners in this group
              </div>
              <ul className="mt-2 space-y-2">
                {group.findings.map((finding) => (
                  <li
                    key={finding.findingId}
                    className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[13px]"
                  >
                    <span className="font-mono text-slate-200">{socketLabel(finding)}</span>
                    <SeverityBadge severity={finding.severity} />
                    <ExposureBadge exposure={exposureOf(finding)} />
                    <CopyId id={finding.findingId} className="ml-auto" />
                  </li>
                ))}
              </ul>
              <p className="mt-2.5 text-[12px] leading-relaxed text-slate-500">
                Grouped by service, port and protocol for readability. Every listener keeps its
                own finding ID; the fixed Checker blocks the port and verification checks each
                listener.
              </p>
            </div>
          )}
        </div>

        <div className="min-w-0">
          <div className="rounded-2xl border border-white/10 bg-[#070b11]/80 p-4">
            <div className="flex items-center gap-2 text-[11.5px] font-semibold uppercase tracking-[0.14em] text-slate-400">
              <IconTerminal size={14} />
              Fix preview · fixed Checker
            </div>
            <div className="term mt-3">
              <div>
                <span className="term-key">checker  </span>Checker-Fix-BlockPort
              </div>
              <div>
                <span className="term-key">action   </span>
                <span className="font-semibold text-[#ffd2c4]">
                  {fixActionText(fixTarget ?? primary)}
                </span>
              </div>
              <div>
                <span className="term-key">target   </span>
                {serverName} · port {group.port}/{group.protocol}
              </div>
              <div>
                <span className="term-key">verify   </span>automatic rescan after completion
              </div>
              <div>
                <span className="term-key">contract </span>fixed port-block only — not a shell
              </div>
            </div>

            {eligibilityNote && (
              <div className="mt-3">
                <AlertBanner tone="warning" role="note">
                  {eligibilityNote}
                </AlertBanner>
              </div>
            )}

            {fixTarget && (
              <div className="mt-3 flex items-start gap-2 rounded-xl border border-[#f5b454]/25 bg-[#f5b454]/[0.05] px-3.5 py-2.5 text-[13px] leading-relaxed text-[#ffe3b3]">
                <IconAlert size={15} className="mt-0.5 shrink-0" />
                <span>{fixImpactWarning(fixTarget, serverName)}</span>
              </div>
            )}

            <div className="mt-4 flex flex-wrap gap-2.5">
              {fixTarget ? (
                <button
                  type="button"
                  onClick={() => onReviewFix(fixTarget)}
                  disabled={busy}
                  title={busy ? (busyReason ?? undefined) : "Open the approval drawer"}
                  className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#ff5b3d] px-4 py-2.5 text-[14px] font-semibold text-[#190604] transition-colors hover:bg-[#ff7057] disabled:cursor-not-allowed disabled:bg-white/[0.06] disabled:text-slate-500"
                >
                  <IconShieldCheck size={16} />
                  Review and approve fix
                </button>
              ) : (
                <span className="text-[12.5px] leading-relaxed text-slate-500">
                  Nothing to approve here. ARES never offers a fix that the fixed Checkers do
                  not support.
                </span>
              )}
              <button
                type="button"
                onClick={() => onAskWhy(primary)}
                className={cn(
                  "inline-flex items-center justify-center gap-2 rounded-lg border border-white/10 bg-white/[0.03] px-4 py-2.5 text-[14px] font-medium text-slate-200 transition-colors hover:border-white/20 hover:bg-white/[0.06] hover:text-white",
                )}
              >
                <IconChat size={15} />
                Ask ARES why
              </button>
            </div>
            <p className="mt-3 text-[12px] leading-relaxed text-slate-500">
              Fixed Checker only · Human approval required. AI explains the risk; it cannot run
              commands.
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
