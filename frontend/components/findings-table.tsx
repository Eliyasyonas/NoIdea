"use client";

import { useId } from "react";
import type { Finding } from "@/lib/api";
import {
  canOfferFix,
  exposureOf,
  fixActionText,
  fixEligibilityNote,
  formatSocket,
  groupSocketText,
  socketLabel,
  type FindingGroup,
} from "@/lib/risk";
import {
  cn,
  CopyId,
  ExposureBadge,
  SeverityBadge,
} from "@/components/ui";
import {
  IconCheckCircle,
  IconChevronDown,
  IconEye,
  IconShieldCheck,
} from "@/components/icons";

export type FindingsFilter =
  | "all"
  | "public"
  | "blocked"
  | "loopback"
  | "critical-high"
  | "fixable";

const FILTERS: Array<{ key: FindingsFilter; label: string }> = [
  { key: "all", label: "All" },
  { key: "public", label: "Public" },
  { key: "blocked", label: "Blocked by firewall" },
  { key: "loopback", label: "Local only" },
  { key: "critical-high", label: "Critical / High" },
  { key: "fixable", label: "Fixable" },
];

export function matchesFindingsFilter(group: FindingGroup, filter: FindingsFilter): boolean {
  switch (filter) {
    case "all":
      return true;
    case "public":
      return group.findings.some((finding) => exposureOf(finding) === "public");
    case "blocked":
      return group.findings.some((finding) => finding.blocked);
    case "loopback":
      return group.findings.some((finding) => exposureOf(finding) === "loopback");
    case "critical-high":
      return group.findings.some(
        (finding) => finding.severity === "critical" || finding.severity === "high",
      );
    case "fixable":
      return group.findings.some(canOfferFix);
  }
}

export function filterFindingGroups(
  groups: FindingGroup[],
  filter: FindingsFilter,
): FindingGroup[] {
  if (filter === "all") return groups;
  return groups.filter((group) => matchesFindingsFilter(group, filter));
}

function shortFixNote(group: FindingGroup): string {
  if (group.fixTarget) return "";
  const target = group.findings.find((finding) => !finding.blocked) ?? group.primary;
  if (target.port === 443 && target.protocol === "tcp") return "TCP 443 protected";
  if (target.blocked) return "Blocked";
  return "No automated fix";
}

interface FindingsTableProps {
  scanId: string | null;
  scanning: boolean;
  findings: Finding[];
  groups: FindingGroup[];
  filter: FindingsFilter;
  expandedKey: string | null;
  busy: boolean;
  busyReason: string | null;
  onFilterChange: (filter: FindingsFilter) => void;
  onToggleGroup: (key: string | null) => void;
  onReviewFix: (finding: Finding) => void;
  onAskWhy: (finding: Finding) => void;
}

export function FindingsTable({
  scanId,
  scanning,
  findings,
  groups,
  filter,
  expandedKey,
  busy,
  busyReason,
  onFilterChange,
  onToggleGroup,
  onReviewFix,
  onAskWhy,
}: FindingsTableProps) {
  const baseId = useId();
  const visibleGroups = filterFindingGroups(groups, filter);
  const countFor = (key: FindingsFilter) =>
    key === "all" ? groups.length : groups.filter((g) => matchesFindingsFilter(g, key)).length;

  return (
    <section className="surface px-5 py-5 sm:px-6" aria-label="Findings intelligence">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <div className="text-[12px] font-semibold uppercase tracking-[0.16em] text-slate-500">
            Findings intelligence
          </div>
          <h2 className="font-display mt-1 text-[22px] font-bold text-white">Findings</h2>
          <p className="mt-1 text-[13px] text-slate-400">
            {scanning
              ? "Waiting for the scan to finish — rows appear as soon as findings arrive."
              : findings.length > 0
                ? `${findings.length} ${findings.length === 1 ? "finding" : "findings"} from this scan · grouped into ${groups.length} ${groups.length === 1 ? "row" : "rows"} by service, port and protocol.`
                : "Every row comes from the exact scan shown above."}
          </p>
        </div>
        {scanId && (
          <div className="flex items-center gap-1.5 text-[12.5px] text-slate-500">
            <span>Scan</span>
            <CopyId id={scanId} />
          </div>
        )}
      </div>

      {!scanning && groups.length > 0 && (
        <div
          role="group"
          aria-label="Filter findings"
          className="mt-4 flex flex-wrap gap-2"
        >
          {FILTERS.map((item) => {
            const active = filter === item.key;
            return (
              <button
                key={item.key}
                type="button"
                aria-pressed={active}
                onClick={() => onFilterChange(item.key)}
                className={cn(
                  "inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-[12.5px] font-medium transition-colors",
                  active
                    ? "border-white/25 bg-white/[0.1] text-white"
                    : "border-white/10 bg-white/[0.03] text-slate-400 hover:border-white/20 hover:text-slate-200",
                )}
              >
                {item.label}
                <span
                  className={cn(
                    "rounded-full px-1.5 py-0.5 font-mono text-[11px]",
                    active ? "bg-white/15 text-white" : "bg-white/[0.06] text-slate-500",
                  )}
                >
                  {countFor(item.key)}
                </span>
              </button>
            );
          })}
        </div>
      )}

      {scanning ? (
        <div className="mt-5 space-y-2.5" aria-busy="true">
          {[0, 1, 2, 3].map((row) => (
            <div
              key={row}
              className="flex items-center gap-4 rounded-xl border border-white/[0.05] bg-white/[0.015] px-4 py-4"
            >
              <div className="skeleton h-5 w-20" />
              <div className="skeleton h-5 w-28" />
              <div className="skeleton hidden h-5 flex-1 sm:block" />
              <div className="skeleton hidden h-5 w-32 md:block" />
              <div className="skeleton ml-auto h-8 w-24" />
            </div>
          ))}
          <p className="pt-1 text-center text-[12.5px] text-slate-500">
            Finding rows will populate from the exact scan once it completes.
          </p>
        </div>
      ) : findings.length === 0 ? (
        <div className="mt-5 flex flex-col items-center gap-2 rounded-2xl border border-[#35e0b0]/25 bg-[#35e0b0]/[0.05] px-4 py-8 text-center">
          <IconCheckCircle size={30} className="text-[#35e0b0]" />
          <div className="font-display text-[18px] font-semibold text-white">
            No exposed services found in this scan.
          </div>
          <p className="max-w-md text-[13px] leading-relaxed text-slate-400">
            The fixed Checker returned zero findings. Nothing was changed on the server. If you
            expected a service to show up, confirm it is running and run another scan.
          </p>
        </div>
      ) : visibleGroups.length === 0 ? (
        <div className="mt-5 rounded-2xl border border-white/[0.06] bg-white/[0.02] px-4 py-7 text-center">
          <p className="text-[13.5px] text-slate-400">No findings match this filter.</p>
          <button
            type="button"
            onClick={() => onFilterChange("all")}
            className="mt-3 rounded-lg border border-white/15 bg-white/[0.04] px-3.5 py-2 text-[13px] font-medium text-slate-200 transition-colors hover:border-white/25 hover:text-white"
          >
            Show all findings
          </button>
        </div>
      ) : (
        <div className="mt-4">
          <div className="hidden grid-cols-[112px_minmax(0,1fr)_minmax(0,1.35fr)_minmax(0,1.05fr)_188px_36px] items-center gap-3 px-4 pb-2 text-[11.5px] font-semibold uppercase tracking-[0.12em] text-slate-500 lg:grid">
            <span>Severity</span>
            <span>Service</span>
            <span>Socket</span>
            <span>Exposure</span>
            <span>Fix</span>
            <span className="sr-only">Expand</span>
          </div>
          <ul className="space-y-2">
            {visibleGroups.map((group, index) => {
              const expanded = expandedKey === group.key;
              const panelId = `${baseId}-panel-${index}`;
              const fixTarget = group.fixTarget;
              return (
                <li
                  key={group.key}
                  data-finding-group={group.key}
                  className={cn(
                    "rounded-xl border transition-colors",
                    expanded
                      ? "border-white/[0.14] bg-white/[0.03]"
                      : "border-white/[0.06] bg-white/[0.015] hover:border-white/[0.12]",
                  )}
                >
                  <div className="grid grid-cols-[1fr_auto] items-center gap-x-3 gap-y-2.5 px-4 py-3.5 lg:grid-cols-[112px_minmax(0,1fr)_minmax(0,1.35fr)_minmax(0,1.05fr)_188px_36px] lg:gap-3">
                    <div className="order-1 flex flex-wrap items-center gap-2 lg:order-none">
                      <SeverityBadge severity={group.maxSeverity} />
                    </div>
                    <div className="order-3 min-w-0 lg:order-none">
                      <div className="flex items-baseline gap-2 text-[14px] font-semibold text-white">
                        {group.serviceLabel}
                        {group.findings.length > 1 && (
                          <span className="text-[12px] font-normal text-slate-500">
                            {group.findings.length} listeners
                          </span>
                        )}
                      </div>
                      <div className="mt-0.5 font-mono text-[12px] text-slate-500">
                        port {group.port}/{group.protocol}
                      </div>
                    </div>
                    <div className="order-4 min-w-0 lg:order-none">
                      <div className="break-all font-mono text-[12.5px] leading-relaxed text-slate-300">
                        {group.sockets.length > 2
                          ? `${group.findings.length} sockets · ${formatSocket(group.primary.listenAddress, group.port, group.protocol)} +${group.findings.length - 1}`
                          : groupSocketText(group)}
                      </div>
                    </div>
                    <div className="order-2 flex flex-wrap items-center gap-2 lg:order-none">
                      <ExposureBadge exposure={group.exposure} />
                    </div>
                    <div className="order-5 flex items-center lg:order-none lg:justify-start">
                      {fixTarget ? (
                        <button
                          type="button"
                          onClick={() => onReviewFix(fixTarget)}
                          disabled={busy}
                          title={
                            busy
                              ? (busyReason ?? undefined)
                              : `Review ${fixActionText(fixTarget)}`
                          }
                          className="inline-flex items-center gap-1.5 rounded-lg border border-[#ff5b3d]/45 bg-[#ff5b3d]/10 px-3 py-1.5 text-[12.5px] font-semibold text-[#ffc4b7] transition-colors hover:bg-[#ff5b3d]/20 disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          <IconShieldCheck size={14} />
                          Review fix
                        </button>
                      ) : (
                        <span className="text-[12px] leading-snug text-slate-500">
                          {shortFixNote(group)}
                        </span>
                      )}
                    </div>
                    <button
                      type="button"
                      aria-expanded={expanded}
                      aria-controls={panelId}
                      aria-label={`${expanded ? "Hide" : "Show"} details for ${group.serviceLabel} ${group.port}/${group.protocol}`}
                      onClick={() => onToggleGroup(expanded ? null : group.key)}
                      className="order-6 flex h-8 w-8 items-center justify-center justify-self-end rounded-lg border border-white/10 bg-white/[0.03] text-slate-400 transition-colors hover:border-white/20 hover:text-white lg:order-none"
                    >
                      <IconChevronDown
                        size={16}
                        className={cn("transition-transform", expanded && "rotate-180")}
                      />
                    </button>
                  </div>

                  {expanded && (
                    <div
                      id={panelId}
                      className="anim-rise space-y-2.5 border-t border-white/[0.07] px-4 py-3.5"
                    >
                      {group.findings.map((finding) => {
                        const exposure = exposureOf(finding);
                        const note = fixEligibilityNote(finding);
                        return (
                          <div
                            key={finding.findingId}
                            className="rounded-xl border border-white/[0.07] bg-[#05080d]/70 px-3.5 py-3"
                          >
                            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5">
                              <span className="font-mono text-[13px] font-medium text-slate-100">
                                {socketLabel(finding)}
                              </span>
                              <SeverityBadge severity={finding.severity} />
                              <ExposureBadge exposure={exposure} />
                              <span className="ml-auto inline-flex items-center gap-1.5 text-[12px] text-slate-500">
                                Finding ID
                                <CopyId id={finding.findingId} />
                              </span>
                            </div>
                            <dl className="mt-2.5 grid gap-x-3 gap-y-1.5 text-[12.5px] sm:grid-cols-[96px_minmax(0,1fr)]">
                              <dt className="text-slate-500">Evidence</dt>
                              <dd className="break-words font-mono text-slate-300">
                                {finding.evidence}
                              </dd>
                              <dt className="text-slate-500">Fix types</dt>
                              <dd className="font-mono text-slate-300">
                                {finding.availableFixTypes.length > 0
                                  ? finding.availableFixTypes.join(", ")
                                  : "none available"}
                              </dd>
                              <dt className="text-slate-500">Blocked</dt>
                              <dd className={finding.blocked ? "text-[#8ff3d7]" : "text-slate-300"}>
                                {finding.blocked
                                  ? "true — Blocked by firewall"
                                  : "false — reachable in this scan"}
                              </dd>
                            </dl>
                            <div className="mt-3 flex flex-wrap items-center gap-2">
                              {canOfferFix(finding) ? (
                                <button
                                  type="button"
                                  onClick={() => onReviewFix(finding)}
                                  disabled={busy}
                                  title={busy ? (busyReason ?? undefined) : undefined}
                                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#ff5b3d] px-3 py-1.5 text-[12.5px] font-semibold text-[#190604] transition-colors hover:bg-[#ff7057] disabled:cursor-not-allowed disabled:bg-white/[0.06] disabled:text-slate-500"
                                >
                                  <IconEye size={14} />
                                  Review fix · {fixActionText(finding)}
                                </button>
                              ) : (
                                note && (
                                  <span className="text-[12px] leading-snug text-slate-500">
                                    {note}
                                  </span>
                                )
                              )}
                              <button
                                type="button"
                                onClick={() => onAskWhy(finding)}
                                className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.03] px-3 py-1.5 text-[12.5px] font-medium text-slate-300 transition-colors hover:border-white/20 hover:text-white"
                              >
                                Ask ARES why
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </section>
  );
}
