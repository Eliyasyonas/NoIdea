import type { ReactNode } from "react";
import type { RiskSummary, VerificationComparison } from "@/lib/risk";
import { EXPOSURE_LABEL } from "@/lib/risk";
import { shortId } from "@/lib/format";
import { IconGlobe, IconLock, IconServer, IconShieldCheck } from "@/components/icons";
import { cn } from "@/components/ui";

const SEVERITY_COUNT_KEYS = {
  critical: 0,
  high: 0,
  medium: 0,
  low: 0,
  info: 0,
} as const;

type SeverityKey = keyof typeof SEVERITY_COUNT_KEYS;

export const SEVERITY_CHART_COLOR: Record<SeverityKey, string> = {
  critical: "#ff3b30",
  high: "#ff7a45",
  medium: "#f5b454",
  low: "#5aa7ff",
  info: "#7b879c",
};

const SEVERITY_TEXT: Record<SeverityKey, string> = {
  critical: "Critical",
  high: "High",
  medium: "Medium",
  low: "Low",
  info: "Info",
};

function severityEntries(summary: RiskSummary): { key: SeverityKey; count: number }[] {
  return (Object.keys(SEVERITY_COUNT_KEYS) as SeverityKey[]).map((key) => ({
    key,
    count: summary[key],
  }));
}

function ChartShell({
  title,
  caption,
  children,
  className,
}: {
  title: string;
  caption: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={cn("surface chart-card", className)} aria-label={title}>
      <header className="chart-head">
        <h3 className="chart-title">{title}</h3>
        <p className="chart-caption">{caption}</p>
      </header>
      {children}
    </section>
  );
}

/** Severity donut drawn from the real severity counts of one scan. */
export function SeverityDonut({ summary }: { summary: RiskSummary }) {
  const entries = severityEntries(summary).filter((entry) => entry.count > 0);
  const total = summary.total;
  const radius = 44;
  const circumference = 2 * Math.PI * radius;
  const lengths = entries.map((entry) =>
    total > 0 ? (entry.count / total) * circumference : 0,
  );
  const segments = entries.map((entry, index) => {
    const length = lengths[index];
    const offset = lengths.slice(0, index).reduce((sum, value) => sum + value, 0);
    return {
      key: entry.key,
      color: SEVERITY_CHART_COLOR[entry.key],
      dashArray: `${length} ${Math.max(circumference - length, 0)}`,
      dashOffset: -offset,
      count: entry.count,
    };
  });

  const label =
    total === 0
      ? "Severity donut: this scan reported no findings."
      : `Severity donut: ${entries
          .map((entry) => `${SEVERITY_TEXT[entry.key]} ${entry.count}`)
          .join(", ")} of ${total} findings.`;

  return (
    <ChartShell
      title="Findings by severity"
      caption={`Real counts from this scan · ${total} ${total === 1 ? "finding" : "findings"}`}
    >
      <div className="chart-donut-row">
        <svg
          className="chart-donut"
          viewBox="0 0 120 120"
          role="img"
          aria-label={label}
          width={132}
          height={132}
        >
          <title>{label}</title>
          <circle
            cx="60"
            cy="60"
            r={radius}
            fill="none"
            stroke="var(--line)"
            strokeWidth="13"
          />
          <g transform="rotate(-90 60 60)">
            {segments.map((segment) => (
              <circle
                key={segment.key}
                className="chart-arc"
                cx="60"
                cy="60"
                r={radius}
                fill="none"
                stroke={segment.color}
                strokeWidth="13"
                strokeDasharray={segment.dashArray}
                strokeDashoffset={segment.dashOffset}
                strokeLinecap="butt"
              >
                <title>{`${SEVERITY_TEXT[segment.key]}: ${segment.count}`}</title>
              </circle>
            ))}
          </g>
          <text x="60" y="56" textAnchor="middle" className="chart-donut-total">
            {total}
          </text>
          <text x="60" y="72" textAnchor="middle" className="chart-donut-label">
            {total === 1 ? "finding" : "findings"}
          </text>
        </svg>
        <ul className="chart-legend">
          {(Object.keys(SEVERITY_COUNT_KEYS) as SeverityKey[]).map((key) => (
            <li key={key} className="chart-legend-row">
              <span
                className="chart-swatch"
                style={{ backgroundColor: SEVERITY_CHART_COLOR[key] }}
                aria-hidden="true"
              />
              <span className="chart-legend-label">{SEVERITY_TEXT[key]}</span>
              <span className="chart-legend-count">{summary[key]}</span>
            </li>
          ))}
        </ul>
      </div>
    </ChartShell>
  );
}

/**
 * Severity share bar. Widths are the real share of each severity in this scan;
 * the formula is stated in the caption so it never reads as a fake score.
 */
export function SeverityShareBar({ summary }: { summary: RiskSummary }) {
  const total = summary.total;
  const entries = severityEntries(summary);
  const unblockedRisky = summary.criticalHighUnblocked;
  const caption =
    total === 0
      ? "No findings to summarise."
      : `Segment width = that severity's count ÷ ${total} findings in this scan. Visual summary, not a score.`;

  return (
    <ChartShell title="Risk composition" caption={caption}>
      {total === 0 ? (
        <p className="chart-empty">This scan reported no listeners at all.</p>
      ) : (
        <>
          <div
            className="chart-share"
            role="img"
            aria-label={`Risk composition: ${entries
              .filter((entry) => entry.count > 0)
              .map((entry) => `${SEVERITY_TEXT[entry.key]} ${entry.count}`)
              .join(", ")}.`}
          >
            {entries
              .filter((entry) => entry.count > 0)
              .map((entry) => (
                <span
                  key={entry.key}
                  className="chart-share-segment"
                  style={{
                    width: `${(entry.count / total) * 100}%`,
                    backgroundColor: SEVERITY_CHART_COLOR[entry.key],
                  }}
                >
                  <span className="sr-only">{`${SEVERITY_TEXT[entry.key]}: ${entry.count}`}</span>
                </span>
              ))}
          </div>
          <ul className="chart-legend chart-legend-wide">
            {entries.map((entry) => (
              <li key={entry.key} className="chart-legend-row">
                <span
                  className="chart-swatch"
                  style={{ backgroundColor: SEVERITY_CHART_COLOR[entry.key] }}
                  aria-hidden="true"
                />
                <span className="chart-legend-label">{SEVERITY_TEXT[entry.key]}</span>
                <span className="chart-legend-count">{entry.count}</span>
              </li>
            ))}
          </ul>
          <p className="chart-note">
            {unblockedRisky === 0
              ? "No critical or high finding is currently unblocked."
              : `${unblockedRisky} critical or high ${unblockedRisky === 1 ? "finding is" : "findings are"} unblocked.`}
          </p>
        </>
      )}
    </ChartShell>
  );
}

export interface ExposureCounts {
  publicListeners: number;
  loopback: number;
  privateInterface: number;
  blocked: number;
}

/** Internet → public listeners → server, with local-only and blocked listeners inside the server boundary. */
export function ExposureDiagram({
  counts,
  serverName,
}: {
  counts: ExposureCounts;
  serverName: string;
}) {
  const inside = counts.loopback + counts.privateInterface + counts.blocked;
  return (
    <ChartShell
      title="Exposure map"
      caption="Real listener addresses from this scan. Colour is never the only signal — every lane is labelled."
    >
      <div className="exposure-diagram">
        <div className="exposure-internet">
          <IconGlobe size={18} className="exposure-icon" />
          <span className="exposure-node-label">Internet</span>
        </div>
        <div
          className={cn("exposure-wire", counts.publicListeners > 0 ? "exposure-wire-danger" : "")}
          aria-hidden="true"
        />
        <div
          className={cn(
            "exposure-lane",
            counts.publicListeners > 0 ? "exposure-lane-danger" : "exposure-lane-safe",
          )}
        >
          <span className="exposure-lane-label">
            {counts.publicListeners > 0 ? "Publicly listening" : "No public listeners"}
          </span>
          <span className="exposure-lane-count">{counts.publicListeners}</span>
          <span className="exposure-lane-note">
            {counts.publicListeners > 0
              ? "Reachable from outside this server"
              : "Nothing is reachable from outside"}
          </span>
        </div>
        <div className="exposure-wire" aria-hidden="true" />
        <div className="exposure-server">
          <div className="exposure-server-head">
            <IconServer size={16} className="exposure-icon" />
            <span className="exposure-node-label">{serverName}</span>
          </div>
          <ul className="exposure-inner">
            <li className="exposure-inner-row">
              <span className="exposure-inner-label">{EXPOSURE_LABEL.loopback}</span>
              <span className="exposure-inner-count">{counts.loopback}</span>
            </li>
            <li className="exposure-inner-row">
              <span className="exposure-inner-label">{EXPOSURE_LABEL.private}</span>
              <span className="exposure-inner-count">{counts.privateInterface}</span>
            </li>
            <li className="exposure-inner-row exposure-inner-safe">
              <span className="exposure-inner-label">
                <IconLock size={13} className="exposure-icon-inline" />
                {EXPOSURE_LABEL.blocked}
              </span>
              <span className="exposure-inner-count">{counts.blocked}</span>
            </li>
          </ul>
          <p className="exposure-footnote">
            {inside} {inside === 1 ? "listener" : "listeners"} sit behind the server boundary.
          </p>
        </div>
      </div>
    </ChartShell>
  );
}

function DeltaRow({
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
  const max = Math.max(before, after, 1);
  const improved = goodWhenLower ? after < before : after > before;
  const unchanged = after === before;
  return (
    <div className="delta-row">
      <div className="delta-head">
        <span className="delta-label">{label}</span>
        <span
          className={cn(
            "delta-verdict",
            unchanged ? "delta-flat" : improved ? "delta-good" : "delta-bad",
          )}
        >
          {unchanged ? "unchanged" : improved ? "improved" : "worse"}
        </span>
      </div>
      <div className="delta-bars">
        <div className="delta-bar-line">
          <span className="delta-tag">Before</span>
          <span className="delta-track">
            <span
              className="delta-fill delta-fill-before"
              style={{ width: `${(before / max) * 100}%` }}
            />
          </span>
          <span className="delta-value">{before}</span>
        </div>
        <div className="delta-bar-line">
          <span className="delta-tag">After</span>
          <span className="delta-track">
            <span
              className="delta-fill delta-fill-after"
              style={{ width: `${(after / max) * 100}%` }}
            />
          </span>
          <span className="delta-value">{after}</span>
        </div>
      </div>
    </div>
  );
}

/** Before/after proof chart. Both sides come from the two real scans. */
export function BeforeAfterChart({ comparison }: { comparison: VerificationComparison }) {
  const before = comparison.scanSummaryBefore;
  const after = comparison.scanSummaryAfter;
  const label = `Before and after ${comparison.serviceLabel} ${comparison.port}/${comparison.protocol}: ` +
    `critical and high unblocked ${before.criticalHighUnblocked} → ${after.criticalHighUnblocked}, ` +
    `blocked by firewall ${before.blockedByFirewall} → ${after.blockedByFirewall}.`;
  return (
    <ChartShell
      title="Before / after"
      caption={`scan ${shortId(comparison.before.scanId)} → scan ${shortId(comparison.after.scanId)} · real counts from both scans`}
    >
      <div className="before-after" role="img" aria-label={label}>
        <DeltaRow
          label="Critical / High unblocked"
          before={before.criticalHighUnblocked}
          after={after.criticalHighUnblocked}
          goodWhenLower
        />
        <DeltaRow
          label="Public listeners"
          before={before.publicListeners}
          after={after.publicListeners}
          goodWhenLower
        />
        <DeltaRow
          label="Blocked by firewall"
          before={before.blockedByFirewall}
          after={after.blockedByFirewall}
          goodWhenLower={false}
        />
      </div>
      <p className="chart-note">
        {comparison.verified ? (
          <span className="delta-good">
            <IconShieldCheck size={14} className="exposure-icon-inline" /> The verification scan
            reports this listener as {EXPOSURE_LABEL.blocked.toLowerCase()}.
          </span>
        ) : (
          <>Not confirmed yet — {comparison.reason ?? "the after scan does not prove the block."}</>
        )}
      </p>
    </ChartShell>
  );
}