import { cn, Spinner } from "@/components/ui";
import { IconCheck, IconRefresh, IconX } from "@/components/icons";

export type ProofStepId =
  | "connected"
  | "scanned"
  | "explained"
  | "approved"
  | "fixed"
  | "verified";

export type ProofStepState = "done" | "active" | "pending" | "failed";

export interface ProofStep {
  id: ProofStepId;
  label: string;
  state: ProofStepState;
  detail?: string;
  time?: string;
  actionLabel?: string;
  onAction?: () => void;
}

const NODE_STATE: Record<ProofStepState, string> = {
  done: "border-[#35e0b0]/60 bg-[#35e0b0]/15 text-[#8ff3d7]",
  active: "border-[#ff8a72]/70 bg-[#ff5b3d]/15 text-[#ffb3a3]",
  failed: "border-[#ff3b30]/70 bg-[#ff3b30]/15 text-[#ffb3ab]",
  pending: "border-white/15 bg-[#0c1118] text-slate-500",
};

const LABEL_STATE: Record<ProofStepState, string> = {
  done: "text-slate-200",
  active: "text-white",
  failed: "text-[#ffb3a3]",
  pending: "text-slate-500",
};

const STATE_TEXT: Record<ProofStepState, string> = {
  done: "Complete",
  active: "In progress",
  failed: "Failed",
  pending: "Not started",
};

function StepNode({ step, index }: { step: ProofStep; index: number }) {
  return (
    <span
      className={cn(
        "relative z-10 flex h-10 w-10 shrink-0 items-center justify-center rounded-full border-2",
        NODE_STATE[step.state],
      )}
    >
      {step.state === "done" ? (
        <IconCheck size={17} />
      ) : step.state === "failed" ? (
        <IconX size={16} />
      ) : step.state === "active" ? (
        <Spinner size={15} />
      ) : (
        <span className="font-mono text-[12.5px]">{index + 1}</span>
      )}
      {step.state === "active" && (
        <span
          aria-hidden="true"
          className="core-ring-pulse absolute inset-0 rounded-full border border-[#ff8a72]/60"
        />
      )}
    </span>
  );
}

function StepCopy({ step }: { step: ProofStep }) {
  return (
    <span className="flex min-w-0 flex-col items-center gap-0.5 text-center md:items-center">
      <span className={cn("text-[13.5px] font-semibold", LABEL_STATE[step.state])}>
        {step.label}
      </span>
      {step.detail && (
        <span className="max-w-[150px] text-[12px] leading-snug text-slate-500">
          {step.detail}
        </span>
      )}
      {step.time && <span className="font-mono text-[11.5px] text-slate-500">{step.time}</span>}
      {step.state === "failed" && step.actionLabel && step.onAction && (
        <button
          type="button"
          onClick={step.onAction}
          className="mt-1 inline-flex items-center gap-1 rounded-md border border-[#ff5b3d]/40 bg-[#ff5b3d]/10 px-2 py-1 text-[12px] font-medium text-[#ffc4b7] transition-colors hover:bg-[#ff5b3d]/20"
        >
          <IconRefresh size={12} />
          {step.actionLabel}
        </button>
      )}
    </span>
  );
}

export function ProofTimeline({ steps }: { steps: ProofStep[] }) {
  const doneCount = steps.filter((step) => step.state === "done").length;
  const progress = steps.length > 1 ? Math.min(1, doneCount / (steps.length - 1)) : 0;

  return (
    <section className="surface px-5 py-5 sm:px-6" aria-label="Proof timeline">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="text-[12px] font-semibold uppercase tracking-[0.16em] text-slate-500">
            Proof timeline
          </div>
          <div className="mt-0.5 text-[13px] text-slate-400">
            Detect → Explain → Approve → Verify. Every step is evidence from this session.
          </div>
        </div>
        <span className="rounded-full border border-white/10 bg-white/[0.03] px-2.5 py-1 font-mono text-[12px] text-slate-400">
          {doneCount}/{steps.length} complete
        </span>
      </div>

      {/* Desktop: horizontal track */}
      <div className="relative hidden md:block">
        <div
          aria-hidden="true"
          className="absolute left-[8.333%] right-[8.333%] top-[19px] h-[2px] overflow-hidden rounded-full bg-white/[0.08]"
        >
          <div
            className="timeline-fill h-full w-full rounded-full bg-gradient-to-r from-[#ff7a5c] via-[#f5b454] to-[#35e0b0]"
            style={{ transform: `scaleX(${progress})` }}
          />
        </div>
        <ol className="relative grid grid-cols-6 gap-2">
          {steps.map((step, index) => (
            <li
              key={step.id}
              className="flex flex-col items-center gap-2"
              aria-label={`${step.label}: ${STATE_TEXT[step.state]}`}
            >
              <StepNode step={step} index={index} />
              <StepCopy step={step} />
            </li>
          ))}
        </ol>
      </div>

      {/* Mobile: vertical track */}
      <ol className="space-y-0 md:hidden">
        {steps.map((step, index) => (
          <li
            key={step.id}
            className="relative flex items-start gap-3 pb-5 last:pb-0"
            aria-label={`${step.label}: ${STATE_TEXT[step.state]}`}
          >
            {index < steps.length - 1 && (
              <span
                aria-hidden="true"
                className={cn(
                  "absolute left-[19px] top-10 h-[calc(100%-40px)] w-[2px] rounded-full",
                  step.state === "done"
                    ? "bg-[#35e0b0]/40"
                    : step.state === "failed"
                      ? "bg-[#ff3b30]/40"
                      : "bg-white/[0.08]",
                )}
              />
            )}
            <StepNode step={step} index={index} />
            <div className="min-w-0 pt-1">
              <div className={cn("text-[14px] font-semibold", LABEL_STATE[step.state])}>
                {step.label}
              </div>
              {step.detail && (
                <div className="mt-0.5 text-[12.5px] leading-snug text-slate-500">
                  {step.detail}
                </div>
              )}
              {step.time && (
                <div className="mt-0.5 font-mono text-[12px] text-slate-500">{step.time}</div>
              )}
              {step.state === "failed" && step.actionLabel && step.onAction && (
                <button
                  type="button"
                  onClick={step.onAction}
                  className="mt-1.5 inline-flex items-center gap-1 rounded-md border border-[#ff5b3d]/40 bg-[#ff5b3d]/10 px-2 py-1 text-[12px] font-medium text-[#ffc4b7] transition-colors hover:bg-[#ff5b3d]/20"
                >
                  <IconRefresh size={12} />
                  {step.actionLabel}
                </button>
              )}
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}
