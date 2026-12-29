import { cn } from "@/components/ui";

/**
 * ARES AI identity mark: gradient ring with a slow pulse. The pulse only runs
 * while `thinking`, and reduced-motion users get a static orb.
 */
export function AresOrb({
  size = 36,
  thinking = false,
  className,
}: {
  size?: number;
  thinking?: boolean;
  className?: string;
}) {
  return (
    <span
      className={cn("ares-orb", thinking && "ares-orb-thinking", className)}
      style={{ width: size, height: size }}
      aria-hidden="true"
      data-testid="ares-orb"
    >
      <span className="ares-orb-ring" />
      <span className="ares-orb-core">
        <span className="ares-orb-glyph" />
      </span>
    </span>
  );
}

/** Three-dot thinking indicator paired with an honest status line. */
export function ThinkingDots({ className }: { className?: string }) {
  return (
    <span className={cn("typing-dots", className)} aria-hidden="true">
      <span className="typing-dot" />
      <span className="typing-dot" />
      <span className="typing-dot" />
    </span>
  );
}