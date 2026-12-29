import { useState } from "react";
import { scanStages, type ScanStage, type ScanStageState, type ScanProgressInput } from "@/lib/scan-progress";
import { Elapsed, Spinner, cn } from "@/components/ui";
import { IconAlert, IconCheck } from "@/components/icons";

const STATE_TEXT: Record<ScanStageState, string> = {
  done: "done",
  active: "in progress",
  pending: "waiting",
  failed: "failed",
};

function StageMark({ state }: { state: ScanStageState }) {
  if (state === "done") {
    return (
      <span className="stage-mark stage-mark-done" aria-hidden="true">
        <IconCheck size={12} />
      </span>
    );
  }
  if (state === "failed") {
    return (
      <span className="stage-mark stage-mark-failed" aria-hidden="true">
        <IconAlert size={12} />
      </span>
    );
  }
  if (state === "active") {
    return (
      <span className="stage-mark stage-mark-active" aria-hidden="true">
        <Spinner size={12} />
      </span>
    );
  }
  return <span className="stage-mark stage-mark-pending" aria-hidden="true" />;
}

/**
 * Honest scan progress. Backend-derived stages come from the scan and AI
 * request; intermediate stages are tagged as UI progress so nothing pretends
 * to be a backend signal.
 */
export function ScanProgress({ input, className }: { input: ScanProgressInput; className?: string }) {
  const [mountedAt] = useState(() => Date.now());
  const stages: ScanStage[] = scanStages(input);
  const doneCount = stages.filter((stage) => stage.state === "done").length;
  const failed = stages.some((stage) => stage.state === "failed");
  const percent = Math.round((doneCount / stages.length) * 100);
  const activeStage = stages.find((stage) => stage.state === "active");

  return (
    <section className={cn("surface scan-progress", className)} aria-label="Scan progress">
      <header className="scan-progress-head">
        <div>
          <h2 className="scan-progress-title">
            {failed ? "Scan did not finish" : input.verifying ? "Verification scan" : "Scan progress"}
          </h2>
          <p className="scan-progress-sub">
            {activeStage ? activeStage.label : failed ? "Stopped" : "All stages reported"}
            {" · "}
            {doneCount}/{stages.length} stages done
          </p>
        </div>
        <Elapsed since={input.startedAt ?? mountedAt} className="scan-progress-elapsed" />
      </header>

      <div
        className="scan-progress-track"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percent}
        aria-label="Scan stages completed"
      >
        <span className="scan-progress-fill" style={{ width: `${percent}%` }} />
      </div>

      <ol className="scan-stages">
        {stages.map((stage) => (
          <li
            key={stage.id}
            className={cn("scan-stage", `scan-stage-${stage.state}`)}
            aria-label={`${stage.label}: ${STATE_TEXT[stage.state]}`}
          >
            <StageMark state={stage.state} />
            <span className="scan-stage-body">
              <span className="scan-stage-label">
                {stage.label}
                <span
                  className={cn(
                    "stage-source",
                    stage.source === "backend" ? "stage-source-backend" : "stage-source-ui",
                  )}
                >
                  {stage.source === "backend" ? "backend" : "UI progress"}
                </span>
              </span>
              <span className="scan-stage-detail">{stage.detail}</span>
            </span>
            <span className="scan-stage-state">{STATE_TEXT[stage.state]}</span>
          </li>
        ))}
      </ol>

      <p className="scan-progress-note">
        Backend stages come from the scan and AI status. Stages tagged UI progress are animated
        indicators only — no findings are invented.
      </p>
    </section>
  );
}