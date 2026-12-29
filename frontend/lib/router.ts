import { useEffect, useState } from "react";

export type ViewName = "server" | "result" | "fixes" | "fix" | "activity";

export interface Route {
  view: ViewName;
  findingId: string | null;
}

export const SERVER_ROUTE: Route = { view: "server", findingId: null };

const KNOWN_VIEWS: ViewName[] = ["server", "result", "fixes", "fix", "activity"];

export function parseRoute(hash: string): Route {
  const path = hash.replace(/^#\/?/, "").split("?")[0];
  const segments = path.split("/").filter((segment) => segment.length > 0);
  if (segments.length === 0) return SERVER_ROUTE;
  const [first, second] = segments;
  if (!KNOWN_VIEWS.includes(first as ViewName)) return SERVER_ROUTE;
  if (first === "fix") {
    const id = second ? decodeURIComponent(second) : "";
    return { view: "fix", findingId: id.length > 0 ? id : null };
  }
  return { view: first as ViewName, findingId: null };
}

export function routeHash(route: Route): string {
  if (route.view === "fix") {
    return route.findingId
      ? `#/fix/${encodeURIComponent(route.findingId)}`
      : "#/fixes";
  }
  return `#/${route.view}`;
}

export function navigate(route: Route, options: { replace?: boolean } = {}): void {
  if (typeof window === "undefined") return;
  const hash = routeHash(route);
  if (window.location.hash === hash) return;
  if (options.replace) {
    window.history.replaceState(null, "", hash);
    window.dispatchEvent(new Event("hashchange"));
    return;
  }
  window.location.hash = hash;
}

/** Session-scoped recovery hints. Holds only opaque ARES ids — never credentials. */
export const LAST_SCAN_KEY = "ares.lastScanId";
export const LAST_SERVER_KEY = "ares.lastServerId";

export function rememberLastScan(scanId: string | null): void {
  if (typeof window === "undefined") return;
  try {
    if (scanId) window.sessionStorage.setItem(LAST_SCAN_KEY, scanId);
    else window.sessionStorage.removeItem(LAST_SCAN_KEY);
  } catch {
    // Storage can be unavailable (private mode); recovery then falls back to the URL-less flow.
  }
}

export function recallLastScan(): string | null {
  if (typeof window === "undefined") return null;
  try {
    return window.sessionStorage.getItem(LAST_SCAN_KEY);
  } catch {
    return null;
  }
}

export function rememberLastServer(serverId: string | null): void {
  if (typeof window === "undefined") return;
  try {
    if (serverId) window.sessionStorage.setItem(LAST_SERVER_KEY, serverId);
    else window.sessionStorage.removeItem(LAST_SERVER_KEY);
  } catch {
    // ignore
  }
}

export function recallLastServer(): string | null {
  if (typeof window === "undefined") return null;
  try {
    return window.sessionStorage.getItem(LAST_SERVER_KEY);
  } catch {
    return null;
  }
}

/**
 * Hash route subscription. The first render always uses SERVER_ROUTE so the
 * server-rendered shell and the first client render agree; the real route is
 * picked up in the effect.
 */
export function useRoute(): Route {
  const [route, setRoute] = useState<Route>(SERVER_ROUTE);

  useEffect(() => {
    const sync = () => setRoute(parseRoute(window.location.hash));
    sync();
    window.addEventListener("hashchange", sync);
    window.addEventListener("popstate", sync);
    return () => {
      window.removeEventListener("hashchange", sync);
      window.removeEventListener("popstate", sync);
    };
  }, []);

  return route;
}