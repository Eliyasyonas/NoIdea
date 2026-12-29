import { cn } from "@/components/ui";
import {
  IconRadar,
  IconShield,
  IconShieldAlert,
  IconShieldCheck,
} from "@/components/icons";

export type CoreState =
  | "idle"
  | "scanning"
  | "danger"
  | "attention"
  | "protected"
  | "fixing"
  | "verified"
  | "offline";

const CORE_COLOR: Record<CoreState, string> = {
  idle: "#93a3ba",
  offline: "#77839a",
  scanning: "#ff7a5c",
  fixing: "#7fb8ff",
  danger: "#ff6a4f",
  attention: "#f5b454",
  protected: "#35e0b0",
  verified: "#35e0b0",
};

function CoreGlyph({ state }: { state: CoreState }) {
  if (state === "scanning") return <IconRadar size={42} />;
  if (state === "verified" || state === "protected") return <IconShieldCheck size={42} />;
  if (state === "danger" || state === "attention" || state === "offline") {
    return <IconShieldAlert size={42} />;
  }
  return <IconShield size={42} />;
}

export function ServerCore({
  state,
  size = 190,
  className,
}: {
  state: CoreState;
  size?: number;
  className?: string;
}) {
  const color = CORE_COLOR[state];
  const spin = state === "scanning" || state === "fixing";
  const pulse =
    state === "scanning" || state === "fixing" || state === "danger" || state === "attention";
  const calm = state === "protected" || state === "verified";

  return (
    <div
      aria-hidden="true"
      className={cn("relative shrink-0", className)}
      style={{ width: size, height: size, color }}
    >
      <svg viewBox="0 0 200 200" className="h-full w-full">
        <circle cx="100" cy="100" r="94" fill="none" stroke="currentColor" strokeOpacity="0.12" strokeWidth="1" />
        <g className="core-slow" style={{ transformOrigin: "100px 100px" }}>
          <circle
            cx="100"
            cy="100"
            r="88"
            fill="none"
            stroke="currentColor"
            strokeOpacity="0.4"
            strokeWidth="1.2"
            strokeDasharray="2 10"
          />
        </g>
        <circle cx="100" cy="100" r="74" fill="none" stroke="currentColor" strokeOpacity="0.16" strokeWidth="1" />
        <g
          className={spin ? "core-sweep" : undefined}
          style={{ transformOrigin: "100px 100px" }}
        >
          <circle
            cx="100"
            cy="100"
            r="64"
            fill="none"
            stroke="currentColor"
            strokeOpacity="0.9"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeDasharray="130 272"
            transform="rotate(-90 100 100)"
          />
          <circle
            cx="100"
            cy="100"
            r="64"
            fill="none"
            stroke="currentColor"
            strokeOpacity="0.28"
            strokeWidth="2"
            strokeLinecap="round"
            strokeDasharray="36 366"
            transform="rotate(70 100 100)"
          />
        </g>
        {pulse && (
          <circle
            cx="100"
            cy="100"
            r="70"
            fill="none"
            stroke="currentColor"
            strokeOpacity="0.5"
            strokeWidth="1.5"
            className="core-ring-pulse"
            style={{ transformOrigin: "100px 100px" }}
          />
        )}
        <circle
          cx="100"
          cy="100"
          r="48"
          fill="currentColor"
          fillOpacity="0.09"
          stroke="currentColor"
          strokeOpacity="0.45"
          strokeWidth="1.2"
          className={calm ? "core-breathe" : undefined}
          style={{ transformOrigin: "100px 100px" }}
        />
        {calm && (
          <circle
            cx="100"
            cy="100"
            r="54"
            fill="none"
            stroke="currentColor"
            strokeOpacity="0.25"
            strokeWidth="1"
            className="core-breathe"
            style={{ transformOrigin: "100px 100px" }}
          />
        )}
      </svg>
      <div className="absolute inset-0 flex items-center justify-center">
        <CoreGlyph state={state} />
      </div>
    </div>
  );
}
