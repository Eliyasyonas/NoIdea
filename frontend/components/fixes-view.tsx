"use client";

import type { Finding, Scan } from "@/lib/api";
import { formatDateTime, formatTimeOfDay } from "@/lib/format";
import {
  EXPOSURE_LABEL,
  canOfferFix,
  fixActionText,
  fixEligibilityNote,
  isProtectedPort,
  severityLabel,
  whyItMatters,
  type FindingGroup,
  type VerificationComparison,
} from "@/lib/risk";
import { AlertBanner, ExposureBadge, SeverityBadge, Spinner, cn } from "@/components/ui";
import { IconArrowRight, IconCheck, IconLock, IconPlay, IconRadar } from "@/components/icons";

export type FixBucket = "fixFirst" | "otherFixes" | "blockedSafe" | "noFix";

const BUCKET_META: Record<FixBucket, { title: string; hint: string }> = {
  fixFirst: {
    title: "Fix first",
    hint: "Critical or high severity and still reachable. Approve these before anything else.",
  },
  otherFixes: {
    title: "Other available fixes",
    hint: "Lower severity listeners ARES can block with the same fixed Checker.",
  },
  blockedSafe: {
    title: "Blocked / already safe",
    hint: "The firewall already blocks these. No approval needed.",
  },
  noFix: {
    title: "No automated fix",
    hint: "ARES does not offer a change here. Review with your own runbook.",
  },
};

const BUCKET_ORDER: FixBucket[] = ["fixFirst", "otherFixes", "blockedSafe", "noFix"];

export function bucketOf(group: FindingGroup, comparison: VerificationComparison | null): FixBucket {
  if (group.exposure === "blocked" && !group.fixTarget) return "blockedSafe";
  if (!group.fixTarget) {
    return group.exposure === "blocked" ? "blockedSafe" : "noFix";
  }
  if (
    comparison &&
    comparison.verified &&
    comparison.key === group.key &&
    comparison.after.exposure === "blocked"
  ) {
    return "blockedSafe";
  }
  return group.maxSeverity === "critical" || group.maxSeverity === "high"
    ? "fixFirst"
    : "otherFixes";
}

function groupStatus(group: FindingGroup, bucket: FixBucket): string {
  if (bucket === "blockedSafe") return "Blocked by firewall";
  if (bucket === "noFix") {
    return isProtectedPort(group.primary) ? "Protected port" : "No automated fix offered";
  }
  return "Ready for your approval";
}

function FixCard({
  group,
  bucket,
  busy,
  busyReason,
  onOpenFix,
}: {
  group: FindingGroup;
  bucket: FixBucket;
  busy: boolean;
  busyReason: string | null;
  onOpenFix: (finding: Finding) => void;
}) {
  const target = group.fixTarget;
  const listeners = group.findings.length;
  const note = target ? null : fixEligibilityNote(group.primary);

  return (
    <li className="fix-card" data-fix-group={group.key}>
      <div className="fix-card-head">
        <div className="min-w-0">
          <div className="fix-card-title">
            {group.serviceLabel}
            <span className="fix-card-socket">
              {group.port}/{group.protocol}
            </span>
          </div>
          <div className="fix-card-badges">
            <SeverityBadge severity={group.maxSeverity} />
            <ExposureBadge exposure={group.exposure} />
            <span
              className={cn(
                "fix-status",
                bucket === "blockedSafe" && "fix-status-safe",
                bucket === "noFix" && "fix-status-muted",
                (bucket === "fixFirst" || bucket === "otherFixes") && "fix-status-action",
              )}
            >
              {bucket === "blockedSafe" ? <IconLock size={12} /> : null}
              {groupStatus(group, bucket)}
            </span>
          </div>
        </div>
        <div className="fix-card-count">
          <span className="fix-card-count-value">{listeners}</span>
          <span className="fix-card-count-label">
            {listeners === 1 ? "listener" : "listeners"}
          </span>
        </div>
      </div>

      <p className="fix-card-risk">{whyItMatters(group.primary)}</p>

      <dl className="fix-card-meta">
        <dt>Exposure</dt>
        <dd>{EXPOSURE_LABEL[group.exposure]}</dd>
        <dt>Sockets</dt>
        <dd className="font-mono">{group.sockets.join(" · ")}</dd>
        {target ? (
          <>
            <dt>Exact action</dt>
            <dd>{fixActionText(target)}</dd>
            <dt>Effort</dt>
            <dd>One fixed Checker run — typically seconds</dd>
            <dt>Verification</dt>
            <dd>Automatic fresh rescan; claimed only as Blocked by firewall</dd>
          </>
        ) : (
          <>
            <dt>Severity</dt>
            <dd>{severityLabel(group.maxSeverity)}</dd>
            <dt>Why no fix</dt>
            <dd>{note ?? "ARES only changes what a fixed Checker contract covers."}</dd>
          </>
        )}
      </dl>

      {bucket === "blockedSafe" ? (
        <p className="fix-card-safe-note">
          <IconCheck size={13} /> Nothing to approve — the firewall already blocks this port.
        </p>
      ) : target ? (
        <div className="fix-card-actions">
          <button
            type="button"
            className="btn-primary btn-sm"
            onClick={() => onOpenFix(target)}
            disabled={busy}
            title={busy ? (busyReason ?? "Another action is running on this server") : undefined}
          >
            Review fix
            <IconArrowRight size={14} />
          </button>
          {listeners > 1 ? (
            <span className="fix-card-group-note">
              Covers all {listeners} listeners on this port with one rule.
            </span>
          ) : null}
        </div>
      ) : (
        <p className="fix-card-muted-note">Review this yourself — ARES will not change it.</p>
      )}
    </li>
  );
}

export function FixesView({
  serverName,
  scan,
  groups,
  comparison,
  busy,
  busyReason,
  canRunScan,
  runDisabledReason,
  onOpenFix,
  onRunScan,
  onOpenResult,
}: {
  serverName: string;
  scan: Scan | null;
  groups: FindingGroup[];
  comparison: VerificationComparison | null;
  busy: boolean;
  busyReason: string | null;
  canRunScan: boolean;
  runDisabledReason: string | null;
  onOpenFix: (finding: Finding) => void;
  onRunScan: () => void;
  onOpenResult: () => void;
}) {
  const buckets = new Map<FixBucket, FindingGroup[]>();
  for (const bucket of BUCKET_ORDER) buckets.set(bucket, []);
  for (const group of groups) {
    buckets.get(bucketOf(group, comparison))?.push(group);
  }
  const urgent = (buckets.get("fixFirst") ?? []).reduce(
    (total, group) => total + group.findings.filter(canOfferFix).length,
    0,
  );
  const offered = (buckets.get("fixFirst")?.length ?? 0) + (buckets.get("otherFixes")?.length ?? 0);

  if (!scan) {
    return (
      <div className="space-y-4">
        <header className="page-head">
          <h1 className="page-title">Fixes needed</h1>
          <p className="page-sub">Fixes come from a finished scan.</p>
        </header>
        <AlertBanner tone="info" role="note">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span>
              No scan has finished for {serverName} yet, so ARES has no findings to fix. Nothing is
              invented here.
            </span>
            <button
              type="button"
              className="btn-primary btn-sm"
              onClick={onRunScan}
              disabled={!canRunScan}
              title={canRunScan ? undefined : (runDisabledReason ?? undefined)}
            >
              {busy ? <Spinner size={13} /> : <IconPlay size={13} />}
              Run security scan
            </button>
          </div>
        </AlertBanner>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <header className="page-head">
        <div>
          <h1 className="page-title">Fixes needed</h1>
          <p className="page-sub">
            {serverName} · scan finished{" "}
            {scan.finishedAt ? formatDateTime(scan.finishedAt) : "just now"}
            {scan.finishedAt ? ` (${formatTimeOfDay(scan.finishedAt)})` : ""}
          </p>
        </div>
        <div className="page-head-stats">
          <span className={cn("page-stat", urgent > 0 && "page-stat-danger")}>
            <span className="page-stat-value">{urgent}</span>
            <span className="page-stat-label">urgent fixes</span>
          </span>
          <span className="page-stat">
            <span className="page-stat-value">{offered}</span>
            <span className="page-stat-label">fixes offered</span>
          </span>
          <button type="button" className="btn-ghost btn-sm" onClick={onOpenResult}>
            <IconRadar size={13} />
            Open result
          </button>
        </div>
      </header>

      {groups.length === 0 ? (
        <AlertBanner tone="success" role="status">
          This scan reported no listeners at all, so there is nothing to fix.
        </AlertBanner>
      ) : (
        <div className="space-y-5">
          {BUCKET_ORDER.map((bucket) => {
            const list = buckets.get(bucket) ?? [];
            if (list.length === 0) return null;
            const meta = BUCKET_META[bucket];
            return (
              <section key={bucket} className="space-y-2.5" aria-label={meta.title}>
                <div className="bucket-head">
                  <h2 className="bucket-title">{meta.title}</h2>
                  <span className="bucket-count">{list.length}</span>
                </div>
                <p className="bucket-hint">{meta.hint}</p>
                <ul className="fix-list">
                  {list.map((group) => (
                    <FixCard
                      key={group.key}
                      group={group}
                      bucket={bucket}
                      busy={busy}
                      busyReason={busyReason}
                      onOpenFix={onOpenFix}
                    />
                  ))}
                </ul>
              </section>
            );
          })}
        </div>
      )}

      <p className="fixes-foot-note">
        ARES only offers a change when the scan reports the listener as reachable and the backend
        lists <span className="font-mono">network.block-port</span> for that finding. TCP 443 is
        never offered a block, and an already blocked listener is never offered a second fix.
      </p>
    </div>
  );
}