"use client";

import type { Scan, Server } from "@/lib/api";
import type { ProofPhase } from "@/lib/proof";
import { formatDateTime, pluralize, shortId } from "@/lib/format";
import { ServerStatusPill, Spinner, cn } from "@/components/ui";
import { ServerCore, type CoreState } from "@/components/server-core";
import {
  IconActivity,
  IconCheck,
  IconList,
  IconLock,
  IconPlay,
  IconPlus,
  IconRadar,
  IconRefresh,
  IconShieldCheck,
  IconTerminal,
} from "@/components/icons";

const TRUST_POINTS = [
  {
    Icon: IconTerminal,
    title: "One fixed Checker",
    body: "The scan is network.important-services only. No arbitrary command ever runs on your server.",
  },
  {
    Icon: IconLock,
    title: "A human approves every change",
    body: "ARES proposes one exact firewall action. Nothing is sent until you tick the acknowledgement.",
  },
  {
    Icon: IconShieldCheck,
    title: "Proof, not promises",
    body: "A fix is called verified only after a fresh scan reports the port Blocked by firewall.",
  },
];

export function ServerView({
  server,
  servers,
  serverListError,
  refreshingServers,
  coreState,
  phase,
  scanning,
  canRunScan,
  runDisabledReason,
  terminalScan,
  findingsCount,
  urgentFixes,
  activityCount,
  onRunScan,
  onOpenRegister,
  onRefreshServers,
  onSelectServer,
  onOpenResult,
  onOpenFixes,
  onOpenActivity,
}: {
  server: Server;
  servers: Server[];
  serverListError: string | null;
  refreshingServers: boolean;
  coreState: CoreState;
  phase: ProofPhase;
  scanning: boolean;
  canRunScan: boolean;
  runDisabledReason: string | null;
  terminalScan: Scan | null;
  findingsCount: number;
  urgentFixes: number;
  activityCount: number;
  onRunScan: () => void;
  onOpenRegister: () => void;
  onRefreshServers: () => void;
  onSelectServer: (serverId: string) => void;
  onOpenResult: () => void;
  onOpenFixes: () => void;
  onOpenActivity: () => void;
}) {
  return (
    <div className="space-y-4">
      <header className="page-head">
        <div>
          <h1 className="page-title">Server</h1>
          <p className="page-sub">
            Connect, check the agent, then run one fixed scan. Everything ARES shows comes from that
            scan.
          </p>
        </div>
      </header>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
        <section className="surface server-card" aria-label="Active server">
          <div className="server-card-main">
            <ServerCore state={coreState} size={104} />
            <div className="min-w-0">
              <h2 className="server-card-name">{server.name}</h2>
              <div className="server-card-meta">
                <ServerStatusPill status={server.status} />
                <span className="server-card-id">server {shortId(server.serverId)}</span>
              </div>
              <p className="server-card-blurb">
                {server.status === "online"
                  ? "Agent is online through AWS Systems Manager. ARES can run the fixed Checker."
                  : server.status === "pending"
                    ? "Waiting for the agent to connect. Run the activation command on the server, then refresh status."
                    : "The agent is offline in AWS Systems Manager. Start it on the server, then refresh status."}
              </p>
              <div className="server-card-actions">
                <button
                  type="button"
                  className="btn-primary"
                  onClick={onRunScan}
                  disabled={!canRunScan}
                  title={canRunScan ? "Runs the fixed Checker and opens the result" : (runDisabledReason ?? undefined)}
                >
                  {scanning ? <Spinner size={15} /> : <IconPlay size={15} />}
                  {scanning ? "Scan running…" : "Run security scan"}
                  <span className="btn-kbd" aria-hidden="true">
                    R
                  </span>
                </button>
                <button
                  type="button"
                  className="btn-ghost"
                  onClick={onRefreshServers}
                  disabled={refreshingServers}
                >
                  {refreshingServers ? <Spinner size={14} /> : <IconRefresh size={14} />}
                  Refresh status
                </button>
              </div>
              {runDisabledReason && !scanning ? (
                <p className="server-card-reason">{runDisabledReason}</p>
              ) : null}
              {serverListError ? (
                <p className="server-card-reason server-card-reason-error">
                  Could not refresh the server list: {serverListError}
                </p>
              ) : null}
            </div>
          </div>

          {terminalScan ? (
            <div className="server-last-scan">
              <div className="server-last-head">
                <span className="server-last-title">Last finished scan</span>
                <span className="server-last-id">scan {shortId(terminalScan.scanId)}</span>
              </div>
              <p className="server-last-line">
                {formatDateTime(terminalScan.finishedAt)} ·{" "}
                {pluralize(findingsCount, "finding")} ·{" "}
                {urgentFixes > 0
                  ? `${urgentFixes} urgent ${urgentFixes === 1 ? "fix" : "fixes"} available`
                  : "no urgent fixes"}
              </p>
              <div className="server-last-actions">
                <button type="button" className="btn-ghost btn-sm" onClick={onOpenResult}>
                  <IconRadar size={13} />
                  Open result
                </button>
                <button type="button" className="btn-ghost btn-sm" onClick={onOpenFixes}>
                  <IconList size={13} />
                  Open fixes
                </button>
              </div>
            </div>
          ) : (
            <div className="server-last-scan server-last-empty">
              <p className="server-last-line">
                {phase === "scanning" || phase === "verifying"
                  ? "A scan is running — open the result page to watch its stages."
                  : "No finished scan yet in this session. Run one to get real evidence."}
              </p>
            </div>
          )}
        </section>

        <div className="space-y-4">
          <section className="surface side-card" aria-label="What ARES does">
            <h2 className="side-card-title">What ARES does</h2>
            <ul className="side-list">
              {TRUST_POINTS.map((point) => (
                <li key={point.title} className="side-list-item">
                  <span className="side-list-icon" aria-hidden="true">
                    <point.Icon size={15} />
                  </span>
                  <span>
                    <span className="side-list-title">{point.title}</span>
                    <span className="side-list-body">{point.body}</span>
                  </span>
                </li>
              ))}
            </ul>
          </section>

          <section className="surface side-card" aria-label="Servers and access">
            <h2 className="side-card-title">Servers</h2>
            {servers.length <= 1 ? (
              <p className="side-card-body">
                One server is attached to this browser session. Access is cookie-based — ARES never
                shows or stores activation codes, tokens or instance identifiers.
              </p>
            ) : (
              <ul className="server-switch">
                {servers.map((item) => (
                  <li key={item.serverId}>
                    <button
                      type="button"
                      className={cn(
                        "server-switch-row",
                        item.serverId === server.serverId && "server-switch-active",
                      )}
                      aria-current={item.serverId === server.serverId ? "true" : undefined}
                      onClick={() => onSelectServer(item.serverId)}
                    >
                      <span className="server-switch-name">{item.name}</span>
                      <ServerStatusPill status={item.status} />
                    </button>
                  </li>
                ))}
              </ul>
            )}
            <div className="side-card-actions">
              <button type="button" className="btn-ghost btn-sm" onClick={onOpenRegister}>
                <IconPlus size={13} />
                Register server
              </button>
              <button type="button" className="btn-ghost btn-sm" onClick={onOpenActivity}>
                <IconActivity size={13} />
                Activity ({activityCount})
              </button>
            </div>
          </section>
        </div>
      </div>

      <section className="surface flow-card" aria-label="Proof flow">
        <h2 className="side-card-title">The proof flow</h2>
        <ol className="flow-steps">
          {[
            { label: "Detect", body: "One fixed Checker scan reads listeners and firewall state." },
            { label: "Explain", body: "Deterministic rules classify; AI explains the exact scan." },
            { label: "Approve", body: "You tick one acknowledgement for one exact action." },
            { label: "Verify", body: "A fresh rescan must report Blocked by firewall." },
          ].map((step, index) => (
            <li key={step.label} className="flow-step">
              <span className="flow-step-index" aria-hidden="true">
                {index + 1}
              </span>
              <span>
                <span className="flow-step-label">{step.label}</span>
                <span className="flow-step-body">{step.body}</span>
              </span>
            </li>
          ))}
        </ol>
        <p className="flow-foot">
          <IconCheck size={13} /> Detect. Explain. Approve. Verify. Every claim on this page is
          evidence from a real scan.
        </p>
      </section>
    </div>
  );
}