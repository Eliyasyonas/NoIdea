"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  aresApi,
  describeError,
  isAccessLostError,
  type Server,
} from "@/lib/api";
import type { ActivityEntry } from "@/components/activity-log";
import { ConnectScreen } from "@/components/register-server";
import { ServerCore } from "@/components/server-core";
import { Workspace } from "@/components/workspace";
import { AresMark } from "@/components/icons";
import { Spinner } from "@/components/ui";
import { rememberLastServer } from "@/lib/router";

type AccessState = "loading" | "none" | "ready" | "error" | "expired";

const PRIMARY_BUTTON =
  "inline-flex items-center justify-center gap-2 rounded-xl bg-[#ff5b3d] px-4 py-2.5 text-[14px] font-semibold text-[#190604] transition-colors hover:bg-[#ff7057] disabled:cursor-not-allowed disabled:opacity-60";

export default function Page() {
  const [access, setAccess] = useState<AccessState>("loading");
  const [servers, setServers] = useState<Server[]>([]);
  const [activeServerId, setActiveServerId] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [serverListError, setServerListError] = useState<string | null>(null);
  const [refreshingServers, setRefreshingServers] = useState(false);
  const [registerOpen, setRegisterOpen] = useState(false);
  const [expiredReason, setExpiredReason] = useState<string | null>(null);
  const [activity, setActivity] = useState<ActivityEntry[]>([]);

  const aliveRef = useRef(true);
  const activityIdRef = useRef(0);
  const accessRef = useRef<AccessState>("loading");

  const pushActivity = useCallback((entry: Omit<ActivityEntry, "id" | "at">) => {
    activityIdRef.current += 1;
    const full: ActivityEntry = {
      ...entry,
      id: activityIdRef.current,
      at: new Date(),
    };
    setActivity((previous) => [full, ...previous].slice(0, 120));
  }, []);

  const loadServers = useCallback(
    async (options: { preferServerId?: string; initial?: boolean } = {}): Promise<
      Server[] | null
    > => {
      const { preferServerId, initial = false } = options;
      setRefreshingServers(true);
      try {
        const list = await aresApi.listServers();
        if (!aliveRef.current) return null;
        setServerListError(null);
        if (list.length === 0) {
          setServers([]);
          setActiveServerId(null);
          setLoadError(null);
          accessRef.current = "none";
          setAccess("none");
          return list;
        }
        setServers(list);
        setActiveServerId((previous) => {
          const wanted = preferServerId ?? previous;
          if (wanted && list.some((item) => item.serverId === wanted)) return wanted;
          const online = list.find((item) => item.status === "online");
          return (online ?? list[0]).serverId;
        });
        setLoadError(null);
        setExpiredReason(null);
        accessRef.current = "ready";
        setAccess("ready");
        return list;
      } catch (error) {
        if (!aliveRef.current) return null;
        if (isAccessLostError(error)) {
          setServers([]);
          setActiveServerId(null);
          setServerListError(null);
          setLoadError(null);
          if (initial || accessRef.current === "loading" || accessRef.current === "none") {
            accessRef.current = "none";
            setAccess("none");
          } else {
            accessRef.current = "expired";
            setAccess("expired");
            setExpiredReason(
              "Your previous access is no longer valid — the session may have expired, been replaced, or the backend may have restarted. Register again or reconnect the demo server.",
            );
            setRegisterOpen(false);
          }
          return null;
        }
        const message = describeError(error);
        if (initial || accessRef.current === "loading") {
          setLoadError(message);
          accessRef.current = "error";
          setAccess("error");
        } else {
          setServerListError(message);
        }
        return null;
      } finally {
        if (aliveRef.current) setRefreshingServers(false);
      }
    },
    [],
  );

  useEffect(() => {
    aliveRef.current = true;
    queueMicrotask(() => {
      if (aliveRef.current) void loadServers({ initial: true });
    });
    return () => {
      aliveRef.current = false;
    };
  }, [loadServers]);

  useEffect(() => {
    rememberLastServer(activeServerId);
  }, [activeServerId]);

  const handleAccessLost = useCallback((reason: string) => {
    setServers([]);
    setActiveServerId(null);
    setServerListError(null);
    setLoadError(null);
    setRegisterOpen(false);
    setExpiredReason(reason);
    accessRef.current = "expired";
    setAccess("expired");
  }, []);

  const handleConnectFinished = async (serverId: string) => {
    setRegisterOpen(false);
    const list = await loadServers({ preferServerId: serverId });
    if (!list || list.length === 0) return;
    const connected = list.find((item) => item.serverId === serverId) ?? list[0];
    pushActivity({
      actor: "You",
      target: connected.name,
      text: "Connected the server to this browser session.",
      tone: "info",
    });
  };

  const handleSelectServer = (serverId: string) => {
    setActiveServerId(serverId);
    const target = servers.find((item) => item.serverId === serverId);
    if (target) {
      pushActivity({
        actor: "You",
        target: target.name,
        text: "Switched the active server.",
        tone: "info",
      });
    }
  };

  if (access === "loading") {
    return (
      <main className="console-stage tone-idle">
        <div className="console-bg" aria-hidden="true" />
        <div className="flex min-h-screen flex-col items-center justify-center gap-6 px-6 text-center">
          <ServerCore state="scanning" size={156} />
          <div>
            <div className="flex items-center justify-center gap-2.5">
              <AresMark size={30} />
              <span className="font-display text-[20px] font-extrabold tracking-[0.16em] text-white">
                ARES
              </span>
            </div>
            <p className="mt-3 text-[14px] text-slate-400" role="status">
              Checking servers linked to this browser…
            </p>
          </div>
        </div>
      </main>
    );
  }

  if (access === "error") {
    return (
      <main className="console-stage tone-idle">
        <div className="console-bg" aria-hidden="true" />
        <div className="mx-auto flex min-h-screen max-w-lg flex-col items-center justify-center gap-4 px-6 text-center">
          <AresMark size={46} />
          <div className="text-[12px] font-semibold uppercase tracking-[0.18em] text-slate-500">
            Connection problem
          </div>
          <h1 className="font-display text-[26px] font-bold leading-tight text-white">
            ARES can’t reach its backend right now.
          </h1>
          <p className="text-[14px] leading-relaxed text-slate-400">
            {loadError ?? "The backend did not answer."}
          </p>
          <p className="text-[13px] leading-relaxed text-slate-500">
            Nothing was changed. Once the backend and the frontend proxy are reachable, try
            again.
          </p>
          <button
            type="button"
            onClick={() => void loadServers({ initial: true })}
            disabled={refreshingServers}
            className={`${PRIMARY_BUTTON} mt-2`}
          >
            {refreshingServers && <Spinner size={14} />}
            Try again
          </button>
        </div>
      </main>
    );
  }

  if (access === "none" || access === "expired") {
    return (
      <ConnectScreen
        variant="root"
        expiredReason={access === "expired" ? expiredReason : null}
        onFinished={handleConnectFinished}
      />
    );
  }

  const activeServer = servers.find((item) => item.serverId === activeServerId) ?? null;

  if (!activeServer) {
    return (
      <ConnectScreen
        variant="root"
        expiredReason={null}
        onFinished={handleConnectFinished}
      />
    );
  }

  return (
    <>
      <Workspace
        key={activeServer.serverId}
        server={activeServer}
        servers={servers}
        serverListError={serverListError}
        refreshingServers={refreshingServers}
        registerOpen={registerOpen}
        activity={activity}
        onSelectServer={handleSelectServer}
        onRefreshServers={() => void loadServers()}
        onOpenRegister={() => setRegisterOpen(true)}
        onAccessLost={handleAccessLost}
        onActivity={pushActivity}
      />
      {registerOpen && (
        <ConnectScreen
          variant="dialog"
          expiredReason={null}
          onClose={() => setRegisterOpen(false)}
          onFinished={handleConnectFinished}
        />
      )}
    </>
  );
}
