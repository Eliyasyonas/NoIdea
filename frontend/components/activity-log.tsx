import { cn } from "@/components/ui";
import { formatClockTime } from "@/lib/format";

export type ActivityActor = "You" | "ARES" | "Checker" | "AI";
export type ActivityTone = "info" | "success" | "warning" | "error";

export interface ActivityEntry {
  id: number;
  at: Date;
  actor: ActivityActor;
  target: string;
  text: string;
  tone: ActivityTone;
}

const ACTOR_STYLE: Record<ActivityActor, string> = {
  You: "border-white/15 bg-white/[0.06] text-slate-200",
  ARES: "border-[#ff5b3d]/40 bg-[#ff5b3d]/10 text-[#ffb8a8]",
  Checker: "border-[#35e0b0]/35 bg-[#35e0b0]/10 text-[#8ff3d7]",
  AI: "border-[#5aa7ff]/35 bg-[#5aa7ff]/10 text-[#b3d4ff]",
};

const TONE_DOT: Record<ActivityTone, string> = {
  info: "bg-slate-400",
  success: "bg-[#35e0b0]",
  warning: "bg-[#f5b454]",
  error: "bg-[#ff5b3d]",
};

const TONE_LABEL: Record<ActivityTone, string> = {
  info: "Info",
  success: "Success",
  warning: "Warning",
  error: "Error",
};

export function ActivityLog({ entries }: { entries: ActivityEntry[] }) {
  return (
    <section className="surface px-5 py-5 sm:px-6" aria-label="Session activity">
      <div className="mb-4 flex flex-wrap items-end justify-between gap-2">
        <div>
          <div className="text-[12px] font-semibold uppercase tracking-[0.16em] text-slate-500">
            Session activity
          </div>
          <div className="mt-0.5 text-[13px] text-slate-400">
            What you, ARES, the Checker and AI did in this browser session.
          </div>
        </div>
        <span className="text-[12px] text-slate-500">
          Session log only — the backend does not expose an audit history, so reloading clears it.
        </span>
      </div>

      {entries.length === 0 ? (
        <div className="surface-inset px-4 py-6 text-center text-[13.5px] text-slate-500">
          No activity yet. Run a scan and the story will show up here.
        </div>
      ) : (
        <ol className="max-h-[340px] space-y-1 overflow-y-auto pr-1">
          {entries.map((entry) => (
            <li
              key={entry.id}
              className="flex flex-wrap items-baseline gap-x-3 gap-y-1 rounded-lg px-2 py-2 text-[13px] transition-colors hover:bg-white/[0.025] sm:flex-nowrap"
            >
              <time
                className="w-[62px] shrink-0 font-mono text-[12px] text-slate-500"
                dateTime={entry.at.toISOString()}
              >
                {formatClockTime(entry.at)}
              </time>
              <span
                className={cn(
                  "inline-flex w-[64px] shrink-0 justify-center rounded-md border px-1.5 py-0.5 text-[11.5px] font-semibold uppercase tracking-[0.06em]",
                  ACTOR_STYLE[entry.actor],
                )}
              >
                {entry.actor}
              </span>
              <span
                className="max-w-[120px] shrink-0 truncate font-mono text-[12px] text-slate-400"
                title={entry.target}
              >
                {entry.target}
              </span>
              <span className="flex min-w-0 flex-1 items-start gap-2 text-slate-300">
                <span
                  aria-hidden="true"
                  className={cn("mt-[7px] h-1.5 w-1.5 shrink-0 rounded-full", TONE_DOT[entry.tone])}
                />
                <span className="min-w-0 break-words">{entry.text}</span>
              </span>
              <span className="sr-only">Status: {TONE_LABEL[entry.tone]}</span>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
