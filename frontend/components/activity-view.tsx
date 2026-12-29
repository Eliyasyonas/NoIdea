"use client";

import { ActivityLog, type ActivityActor, type ActivityEntry } from "@/components/activity-log";
import { IconActivity, IconRadar } from "@/components/icons";

const ACTOR_ORDER: ActivityActor[] = ["You", "Checker", "ARES", "AI"];

export function ActivityView({
  serverName,
  entries,
  onOpenResult,
  hasScan,
}: {
  serverName: string;
  entries: ActivityEntry[];
  onOpenResult: () => void;
  hasScan: boolean;
}) {
  const counts = new Map<ActivityActor, number>();
  for (const entry of entries) {
    counts.set(entry.actor, (counts.get(entry.actor) ?? 0) + 1);
  }

  return (
    <div className="space-y-4">
      <header className="page-head">
        <div>
          <h1 className="page-title">Activity</h1>
          <p className="page-sub">
            {serverName} · what you, the Checker, ARES and the AI did in this browser session.
          </p>
        </div>
        <div className="page-head-stats">
          {ACTOR_ORDER.map((actor) => (
            <span key={actor} className="page-stat">
              <span className="page-stat-value">{counts.get(actor) ?? 0}</span>
              <span className="page-stat-label">{actor}</span>
            </span>
          ))}
          {hasScan && (
            <button type="button" className="btn-ghost btn-sm" onClick={onOpenResult}>
              <IconRadar size={13} />
              Open result
            </button>
          )}
        </div>
      </header>

      {entries.length === 0 ? (
        <section className="surface px-5 py-8 text-center" aria-label="Activity empty">
          <span className="mx-auto flex h-11 w-11 items-center justify-center rounded-2xl border border-white/10 bg-white/[0.04] text-[#b3d4ff]">
            <IconActivity size={20} />
          </span>
          <h2 className="font-display mt-3 text-[20px] font-bold text-white">
            Nothing has happened yet
          </h2>
          <p className="mx-auto mt-2 max-w-lg text-[13.5px] leading-relaxed text-slate-400">
            This log is written by real events only — scans, fixes you approve, verification scans
            and AI answers. It lives in this browser session and is cleared when you reload, because
            the backend does not expose an audit history.
          </p>
        </section>
      ) : (
        <ActivityLog entries={entries} />
      )}
    </div>
  );
}