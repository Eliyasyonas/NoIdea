import type { Route, ViewName } from "@/lib/router";
import { routeHash } from "@/lib/router";
import { cn } from "@/components/ui";
import { IconActivity, IconArrowRight, IconList, IconRadar, IconServer } from "@/components/icons";

const NAV_META: Record<ViewName, { label: string; hint: string; Icon: typeof IconServer }> = {
  server: { label: "Server", hint: "Connection and scan control", Icon: IconServer },
  result: { label: "Result", hint: "Verdict, charts, findings and AI explanation", Icon: IconRadar },
  fixes: { label: "Fixes", hint: "Fixes this scan makes available", Icon: IconList },
  fix: { label: "Fixes", hint: "Fix detail and approval", Icon: IconList },
  activity: { label: "Activity", hint: "Everything ARES recorded this session", Icon: IconActivity },
};

const TAB_ORDER: ViewName[] = ["server", "result", "fixes", "activity"];

export function ConsoleNav({
  route,
  hasScan,
  urgentFixes,
  onNavigate,
  onBack,
  canGoBack,
  contextLabel,
}: {
  route: Route;
  hasScan: boolean;
  urgentFixes: number;
  onNavigate: (view: ViewName) => void;
  onBack: () => void;
  canGoBack: boolean;
  contextLabel?: string | null;
}) {
  const activeView: ViewName = route.view === "fix" ? "fixes" : route.view;
  return (
    <nav className="console-nav" aria-label="ARES sections">
      <div className="console-nav-left">
        <button
          type="button"
          className="nav-back"
          onClick={onBack}
          disabled={!canGoBack}
          aria-label="Go back to the previous section"
          title={canGoBack ? "Back" : "Nothing to go back to yet"}
        >
          <IconArrowRight size={14} className="nav-back-icon" />
          Back
        </button>
        <ul className="nav-tabs">
          {TAB_ORDER.map((view) => {
            const meta = NAV_META[view];
            const active = view === activeView;
            const locked = (view === "result" || view === "fixes") && !hasScan;
            const badge = view === "fixes" ? urgentFixes : 0;
            if (locked) {
              return (
                <li key={view}>
                  <span
                    className="nav-tab nav-tab-disabled"
                    aria-disabled="true"
                    title={
                      view === "result"
                        ? "Run a scan first — the result page needs scan evidence"
                        : "Run a scan first — fixes come from scan findings"
                    }
                  >
                    <meta.Icon size={14} />
                    {meta.label}
                  </span>
                </li>
              );
            }
            return (
              <li key={view}>
                <a
                  href={routeHash({ view, findingId: null })}
                  className={cn("nav-tab", active && "nav-tab-active")}
                  aria-current={active ? "page" : undefined}
                  title={meta.hint}
                  onClick={(event) => {
                    if (event.metaKey || event.ctrlKey || event.shiftKey || event.button !== 0) return;
                    event.preventDefault();
                    onNavigate(view);
                  }}
                >
                  <meta.Icon size={14} />
                  {meta.label}
                  {badge > 0 ? <span className="nav-badge">{badge}</span> : null}
                </a>
              </li>
            );
          })}
        </ul>
      </div>
      {contextLabel ? <span className="nav-context">{contextLabel}</span> : null}
    </nav>
  );
}