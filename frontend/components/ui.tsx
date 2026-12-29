"use client";

import { useEffect, useState, type ReactNode } from "react";
import type { ServerStatus, Severity } from "@/lib/api";
import { formatElapsedSeconds, shortId } from "@/lib/format";
import { EXPOSURE_LABEL, severityLabel, type ExposureKind } from "@/lib/risk";
import { IconAlert, IconCheck, IconCopy } from "@/components/icons";

export function cn(...values: Array<string | false | null | undefined>): string {
  return values.filter(Boolean).join(" ");
}

export function Elapsed({ since, className }: { since: number; className?: string }) {
  const [seconds, setSeconds] = useState(() =>
    Math.max(0, Math.floor((Date.now() - since) / 1000)),
  );
  useEffect(() => {
    const id = window.setInterval(() => {
      setSeconds(Math.max(0, Math.floor((Date.now() - since) / 1000)));
    }, 500);
    return () => window.clearInterval(id);
  }, [since]);
  return <span className={cn("tabular-nums", className)}>{formatElapsedSeconds(seconds)}</span>;
}

export function CopyButton({
  value,
  what = "text",
  compact = false,
  className,
}: {
  value: string;
  what?: string;
  compact?: boolean;
  className?: string;
}) {
  const [state, setState] = useState<"idle" | "copied" | "failed">("idle");

  const handleCopy = async () => {
    let next: "copied" | "failed" = "copied";
    try {
      await navigator.clipboard.writeText(value);
    } catch {
      next = "failed";
    }
    setState(next);
    window.setTimeout(() => setState("idle"), next === "failed" ? 3000 : 2000);
  };

  const showText = !compact || state !== "idle";
  const label =
    state === "copied" ? "Copied" : state === "failed" ? "Copy failed" : `Copy ${what}`;

  return (
    <button
      type="button"
      onClick={() => void handleCopy()}
      title={
        state === "failed"
          ? "Clipboard is unavailable — select the text and copy it manually."
          : `Copy ${what}`
      }
      className={cn(
        "inline-flex shrink-0 items-center gap-1.5 rounded-md border px-2 py-1 text-[12px] font-medium transition-colors",
        state === "copied"
          ? "border-[#35e0b0]/40 bg-[#35e0b0]/10 text-[#8ff3d7]"
          : state === "failed"
            ? "border-[#f5b454]/40 bg-[#f5b454]/10 text-[#ffd996]"
            : "border-white/10 bg-white/[0.04] text-slate-300 hover:border-white/20 hover:text-white",
        className,
      )}
    >
      {state === "copied" ? (
        <IconCheck size={13} />
      ) : state === "failed" ? (
        <IconAlert size={13} />
      ) : (
        <IconCopy size={13} />
      )}
      <span className={showText ? undefined : "sr-only"}>{label}</span>
    </button>
  );
}

export function CopyId({ id, className }: { id: string; className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 font-mono text-[12.5px] text-slate-400",
        className,
      )}
    >
      <span title={id}>{shortId(id)}</span>
      <CopyButton value={id} what="finding ID" compact />
    </span>
  );
}

const SEVERITY_BADGE: Record<Severity, string> = {
  critical: "border-[#ff3b30]/50 bg-[#ff3b30]/15 text-[#ffb3ab]",
  high: "border-[#ff7a45]/50 bg-[#ff7a45]/15 text-[#ffc0a1]",
  medium: "border-[#f5b454]/45 bg-[#f5b454]/12 text-[#ffd996]",
  low: "border-[#5aa7ff]/45 bg-[#5aa7ff]/12 text-[#b3d4ff]",
  info: "border-slate-400/35 bg-slate-400/10 text-slate-300",
};

const SEVERITY_DOT: Record<Severity, string> = {
  critical: "bg-[#ff3b30]",
  high: "bg-[#ff7a45]",
  medium: "bg-[#f5b454]",
  low: "bg-[#5aa7ff]",
  info: "bg-slate-400",
};

export function severityDotClass(severity: Severity): string {
  return SEVERITY_DOT[severity];
}

export function SeverityBadge({
  severity,
  className,
}: {
  severity: Severity;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2 py-0.5 text-[12px] font-semibold uppercase tracking-[0.08em]",
        SEVERITY_BADGE[severity],
        className,
      )}
    >
      <span className={cn("h-1.5 w-1.5 rounded-full", SEVERITY_DOT[severity])} />
      {severityLabel(severity)}
    </span>
  );
}

const EXPOSURE_BADGE: Record<ExposureKind, string> = {
  public: "border-[#ff5b3d]/50 bg-[#ff5b3d]/12 text-[#ffb3a3]",
  private: "border-[#f5b454]/45 bg-[#f5b454]/10 text-[#ffd996]",
  loopback: "border-slate-500/40 bg-slate-500/10 text-slate-300",
  blocked: "border-[#35e0b0]/45 bg-[#35e0b0]/10 text-[#8ff3d7]",
};

const EXPOSURE_DOT: Record<ExposureKind, string> = {
  public: "bg-[#ff6a4f]",
  private: "bg-[#f5b454]",
  loopback: "bg-slate-400",
  blocked: "bg-[#35e0b0]",
};

export function ExposureBadge({
  exposure,
  className,
}: {
  exposure: ExposureKind;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2 py-0.5 text-[12px] font-medium",
        EXPOSURE_BADGE[exposure],
        className,
      )}
    >
      <span className={cn("h-1.5 w-1.5 rounded-full", EXPOSURE_DOT[exposure])} />
      {EXPOSURE_LABEL[exposure]}
    </span>
  );
}

const STATUS_STYLES: Record<
  ServerStatus,
  { label: string; badge: string; dot: string; pulse: boolean }
> = {
  online: {
    label: "Online",
    badge: "border-[#35e0b0]/40 bg-[#35e0b0]/10 text-[#8ff3d7]",
    dot: "bg-[#35e0b0]",
    pulse: true,
  },
  pending: {
    label: "Pending",
    badge: "border-[#f5b454]/40 bg-[#f5b454]/10 text-[#ffd996]",
    dot: "bg-[#f5b454]",
    pulse: true,
  },
  offline: {
    label: "Offline",
    badge: "border-[#ff5b3d]/40 bg-[#ff5b3d]/10 text-[#ffb3a3]",
    dot: "bg-[#ff5b3d]",
    pulse: false,
  },
};

export function ServerStatusPill({
  status,
  className,
}: {
  status: ServerStatus;
  className?: string;
}) {
  const style = STATUS_STYLES[status];
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2 py-0.5 text-[12px] font-semibold uppercase tracking-[0.08em]",
        style.badge,
        className,
      )}
    >
      <span
        className={cn(
          "h-1.5 w-1.5 rounded-full",
          style.dot,
          style.pulse && "status-pulse",
        )}
      />
      {style.label}
    </span>
  );
}

const ALERT_TONES = {
  danger: "border-[#ff5b3d]/35 bg-[#ff5b3d]/[0.07] text-[#ffc9bd]",
  warning: "border-[#f5b454]/35 bg-[#f5b454]/[0.07] text-[#ffe3b3]",
  info: "border-[#5aa7ff]/30 bg-[#5aa7ff]/[0.07] text-[#c8dfff]",
  success: "border-[#35e0b0]/35 bg-[#35e0b0]/[0.07] text-[#b8f5e3]",
} as const;

export function AlertBanner({
  tone,
  children,
  role = "alert",
  className,
}: {
  tone: keyof typeof ALERT_TONES;
  children: ReactNode;
  role?: "alert" | "status" | "note";
  className?: string;
}) {
  return (
    <div
      role={role === "note" ? undefined : role}
      className={cn(
        "flex items-start gap-2.5 rounded-xl border px-3.5 py-3 text-[13.5px] leading-relaxed",
        ALERT_TONES[tone],
        className,
      )}
    >
      <IconAlert size={17} className="mt-0.5 shrink-0" />
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}

export function Spinner({ size = 16, className }: { size?: number; className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "inline-block shrink-0 animate-spin rounded-full border-2 border-current border-t-transparent",
        className,
      )}
      style={{ width: size, height: size }}
    />
  );
}

export function Kbd({ children }: { children: ReactNode }) {
  return <kbd className="kbd">{children}</kbd>;
}
