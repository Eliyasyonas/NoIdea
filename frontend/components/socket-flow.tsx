import type { ReactNode } from "react";
import { cn } from "@/components/ui";
import type { ExposureKind } from "@/lib/risk";
import { IconGlobe, IconLock, IconServer, IconShield, IconX } from "@/components/icons";

type NodeTone = "neutral" | "danger" | "warn" | "safe";

const NODE_TONES: Record<NodeTone, string> = {
  neutral: "border-white/10 bg-white/[0.03] text-slate-300",
  danger: "border-[#ff5b3d]/40 bg-[#ff5b3d]/[0.07] text-[#ffc0b0]",
  warn: "border-[#f5b454]/40 bg-[#f5b454]/[0.06] text-[#ffe0a8]",
  safe: "border-[#35e0b0]/40 bg-[#35e0b0]/[0.07] text-[#9ff3da]",
};

function Node({
  icon,
  title,
  subtitle,
  tone,
}: {
  icon: ReactNode;
  title: string;
  subtitle: string;
  tone: NodeTone;
}) {
  return (
    <div
      className={cn(
        "flex min-w-0 flex-1 basis-0 flex-col items-center gap-1 rounded-xl border px-2 py-2.5 text-center",
        NODE_TONES[tone],
      )}
    >
      <span className="opacity-90">{icon}</span>
      <span className="w-full truncate text-[12px] font-semibold uppercase tracking-[0.06em]">
        {title}
      </span>
      <span className="w-full truncate font-mono text-[11.5px] opacity-80">{subtitle}</span>
    </div>
  );
}

function Wire({
  tone,
  stop = false,
}: {
  tone: "danger" | "muted" | "safe" | "blocked";
  stop?: boolean;
}) {
  return (
    <div className="relative flex w-6 shrink-0 items-center sm:w-9" aria-hidden="true">
      <span
        className={cn(
          "flow-wire",
          tone === "danger" && "flow-wire-danger",
          tone === "safe" && "flow-wire-safe",
          tone === "blocked" && "flow-wire-blocked",
          tone === "muted" && "flow-wire-muted",
        )}
      />
      {stop && (
        <span className="absolute left-1/2 top-1/2 flex h-5 w-5 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border border-[#f5b454]/60 bg-[#0b0f16] text-[#f5b454]">
          <IconX size={11} />
        </span>
      )}
    </div>
  );
}

export function SocketFlow({
  exposure,
  serviceLabel,
  port,
  protocol,
  className,
}: {
  exposure: ExposureKind;
  serviceLabel: string;
  port: number;
  protocol: string;
  className?: string;
}) {
  const socket = `${port}/${protocol}`;

  if (exposure === "blocked") {
    return (
      <div className={cn("flex items-center", className)}>
        <Node icon={<IconGlobe size={18} />} title="Internet" subtitle="inbound traffic" tone="neutral" />
        <Wire tone="blocked" />
        <Node icon={<IconShield size={18} />} title="Firewall" subtitle={`deny ${socket}`} tone="safe" />
        <Wire tone="muted" stop />
        <Node icon={<IconLock size={18} />} title={serviceLabel} subtitle={socket} tone="safe" />
      </div>
    );
  }

  if (exposure === "loopback") {
    return (
      <div className={cn("flex items-center", className)}>
        <Node icon={<IconServer size={18} />} title="This server" subtitle="loopback only" tone="neutral" />
        <Wire tone="muted" />
        <Node icon={<IconShield size={18} />} title="Firewall" subtitle="not involved" tone="neutral" />
        <Wire tone="muted" />
        <Node icon={<IconLock size={18} />} title={serviceLabel} subtitle={socket} tone="neutral" />
      </div>
    );
  }

  if (exposure === "private") {
    return (
      <div className={cn("flex items-center", className)}>
        <Node icon={<IconServer size={18} />} title="Local network" subtitle="same network" tone="warn" />
        <Wire tone="danger" />
        <Node icon={<IconShield size={18} />} title="Firewall" subtitle="no rule" tone="warn" />
        <Wire tone="danger" />
        <Node icon={<IconGlobe size={18} />} title={serviceLabel} subtitle={socket} tone="warn" />
      </div>
    );
  }

  return (
    <div className={cn("flex items-center", className)}>
      <Node icon={<IconGlobe size={18} />} title="Internet" subtitle="anyone can reach" tone="danger" />
      <Wire tone="danger" />
      <Node icon={<IconShield size={18} />} title="Firewall" subtitle="no rule" tone="danger" />
      <Wire tone="danger" />
      <Node icon={<IconServer size={18} />} title={serviceLabel} subtitle={socket} tone="danger" />
    </div>
  );
}
