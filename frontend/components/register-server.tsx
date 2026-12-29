"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  aresApi,
  ApiError,
  describeError,
  type ServerRegistration,
} from "@/lib/api";
import { formatCountdown, formatDateTime } from "@/lib/format";
import { AlertBanner, cn, CopyButton, Spinner } from "@/components/ui";
import {
  AresMark,
  IconArrowRight,
  IconCheck,
  IconClock,
  IconGlobe,
  IconLock,
  IconShieldCheck,
  IconTerminal,
  IconX,
} from "@/components/icons";

const MAX_NAME_LENGTH = 100;

const FLOW_STEPS = ["Detect", "Explain", "Approve", "Fix", "Verify"] as const;

const TRUST_POINTS = [
  {
    icon: IconShieldCheck,
    title: "Fixed Checker only",
    body: "Scans run the fixed checker type network.important-services — nothing else.",
  },
  {
    icon: IconLock,
    title: "Human approval required",
    body: "Nothing changes on your server until you review and approve the exact action.",
  },
  {
    icon: IconGlobe,
    title: "Outbound agent, no inbound ports",
    body: "The server agent connects out to AWS Systems Manager over HTTPS. You never open a port for ARES.",
  },
] as const;

const COMMAND_STEPS = [
  "Open a shell on the server as an admin or root user.",
  "Paste the command above and run it once.",
  "The agent installs, starts, and connects outbound over HTTPS (port 443).",
  "No inbound firewall ports need to be opened.",
  "Come back here and continue — the server stays Pending until its agent connects.",
] as const;

function describeDemoError(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.status === 404) {
      return "Demo mode is not enabled on this backend.";
    }
    if (error.status === 503) {
      return "Demo mode is enabled on this backend, but it is not fully configured.";
    }
  }
  return describeError(error);
}

function ExpiryCountdown({ expiresAt }: { expiresAt: string }) {
  const target = new Date(expiresAt).getTime();
  const [remaining, setRemaining] = useState(() =>
    Number.isFinite(target) ? Math.max(0, target - Date.now()) : 0,
  );

  useEffect(() => {
    if (!Number.isFinite(target)) return;
    const id = window.setInterval(() => {
      setRemaining(Math.max(0, target - Date.now()));
    }, 1000);
    return () => window.clearInterval(id);
  }, [target]);

  if (!Number.isFinite(target)) return null;
  if (remaining <= 0) {
    return (
      <span className="font-semibold text-[#ffb3a3]">
        Activation command expired — register again to get a fresh one.
      </span>
    );
  }
  return (
    <span className="font-mono text-slate-200">{formatCountdown(remaining)}</span>
  );
}

function BrandStory() {
  return (
    <div className="min-w-0">
      <div className="flex items-center gap-3">
        <AresMark size={46} />
        <div>
          <div className="font-display text-[26px] font-bold leading-none tracking-tight text-white">
            ARES
          </div>
          <div className="mt-1.5 text-[11.5px] font-semibold uppercase tracking-[0.22em] text-slate-500">
            Server risk console
          </div>
        </div>
      </div>

      <h1 className="font-display mt-8 text-[36px] font-bold leading-[1.05] tracking-tight text-white sm:text-[46px]">
        Detect. Explain.
        <br />
        Approve. <span className="text-[#8ff3d7]">Verify.</span>
      </h1>
      <p className="mt-4 max-w-md text-[15px] leading-relaxed text-slate-400">
        ARES finds publicly exposed services, explains the risk in plain English, asks you to
        approve any change, and proves the fix with a fresh scan — never with a guess.
      </p>

      <ol className="mt-7 flex flex-wrap items-center gap-1.5" aria-label="Proof flow">
        {FLOW_STEPS.map((step, index) => (
          <li key={step} className="inline-flex items-center gap-1.5">
            <span
              className={cn(
                "rounded-full border px-3 py-1 text-[12.5px] font-semibold",
                step === "Verify"
                  ? "border-[#35e0b0]/45 bg-[#35e0b0]/10 text-[#8ff3d7]"
                  : "border-white/10 bg-white/[0.03] text-slate-300",
              )}
            >
              {step}
            </span>
            {index < FLOW_STEPS.length - 1 && (
              <IconArrowRight size={12} className="text-slate-600" aria-hidden="true" />
            )}
          </li>
        ))}
      </ol>

      <ul className="mt-8 space-y-3.5">
        {TRUST_POINTS.map((point) => (
          <li key={point.title} className="flex items-start gap-3">
            <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-white/10 bg-white/[0.03] text-slate-300">
              <point.icon size={15} aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <div className="text-[13.5px] font-semibold text-white">{point.title}</div>
              <div className="mt-0.5 text-[13px] leading-relaxed text-slate-500">
                {point.body}
              </div>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

interface ConnectScreenProps {
  variant: "root" | "dialog";
  expiredReason: string | null;
  onFinished: (serverId: string) => void | Promise<void>;
  onClose?: () => void;
}

export function ConnectScreen({
  variant,
  expiredReason,
  onFinished,
  onClose,
}: ConnectScreenProps) {
  const [name, setName] = useState("");
  const [nameError, setNameError] = useState<string | null>(null);
  const [registering, setRegistering] = useState(false);
  const [registerError, setRegisterError] = useState<string | null>(null);
  const [registration, setRegistration] = useState<ServerRegistration | null>(null);
  const [continuing, setContinuing] = useState(false);
  const [demoBusy, setDemoBusy] = useState(false);
  const [demoError, setDemoError] = useState<string | null>(null);
  const nameRef = useRef<HTMLInputElement | null>(null);
  const aliveRef = useRef(true);

  useEffect(() => {
    aliveRef.current = true;
    return () => {
      aliveRef.current = false;
    };
  }, []);

  useEffect(() => {
    if (variant !== "dialog") return;
    const node = nameRef.current;
    if (!node) return;
    node.focus({ preventScroll: true });
  }, [variant]);

  const busy = registering || continuing || demoBusy;

  useEffect(() => {
    if (variant !== "dialog" || !onClose) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !busy) {
        event.preventDefault();
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [variant, onClose, busy]);

  const handleRegister = async (event: FormEvent) => {
    event.preventDefault();
    if (busy) return;
    const trimmed = name.trim();
    if (trimmed.length === 0) {
      setNameError("Enter a name for this server.");
      nameRef.current?.focus();
      return;
    }
    if (trimmed.length > MAX_NAME_LENGTH) {
      setNameError(`Keep the name to ${MAX_NAME_LENGTH} characters or fewer.`);
      nameRef.current?.focus();
      return;
    }
    setNameError(null);
    setRegisterError(null);
    setRegistering(true);
    try {
      const result = await aresApi.registerServer(trimmed);
      if (!aliveRef.current) return;
      setRegistration(result);
    } catch (error) {
      if (!aliveRef.current) return;
      setRegisterError(describeError(error));
    } finally {
      if (aliveRef.current) setRegistering(false);
    }
  };

  const handleContinue = async () => {
    if (!registration || busy) return;
    setContinuing(true);
    try {
      await onFinished(registration.serverId);
    } finally {
      if (aliveRef.current) setContinuing(false);
    }
  };

  const handleDemo = async () => {
    if (busy) return;
    setDemoError(null);
    setDemoBusy(true);
    try {
      const server = await aresApi.connectDemoServer();
      if (!aliveRef.current) return;
      await onFinished(server.serverId);
    } catch (error) {
      if (!aliveRef.current) return;
      setDemoError(describeDemoError(error));
    } finally {
      if (aliveRef.current) setDemoBusy(false);
    }
  };

  const card = (
    <div
      className={cn(
        "surface",
        variant === "dialog" && "anim-pop",
      )}
    >
      <div className="flex items-start justify-between gap-3 border-b border-white/[0.07] px-5 py-4 sm:px-6">
        <div className="min-w-0">
          <div className="text-[12px] font-semibold uppercase tracking-[0.16em] text-slate-500">
            {registration ? "Activation command" : "Connect a server"}
          </div>
          <h2
            id="connect-screen-title"
            className="font-display mt-1 text-[22px] font-bold text-white"
          >
            {registration ? "Run this once on your server" : "Register a server"}
          </h2>
        </div>
        {variant === "dialog" && onClose && (
          <button
            type="button"
            onClick={onClose}
            disabled={busy}
            aria-label="Close connect dialog"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-white/10 bg-white/[0.03] text-slate-300 transition-colors hover:border-white/20 hover:text-white disabled:cursor-not-allowed disabled:opacity-40"
          >
            <IconX size={15} />
          </button>
        )}
      </div>

      <div className="space-y-4 px-5 py-5 sm:px-6">
        {expiredReason && !registration && (
          <AlertBanner tone="warning" role="status">
            <span className="font-semibold">This browser’s access expired.</span>{" "}
            {expiredReason}
          </AlertBanner>
        )}

        {registration ? (
          <>
            <p className="text-[13.5px] leading-relaxed text-slate-400">
              Copy the command below and run it once on the server. It installs and starts the
              ARES agent, which connects outbound over HTTPS.
            </p>

            <div className="surface-inset overflow-hidden">
              <div className="flex items-center justify-between gap-2 border-b border-white/[0.07] px-3.5 py-2">
                <span className="inline-flex items-center gap-1.5 text-[11.5px] font-semibold uppercase tracking-[0.14em] text-slate-500">
                  <IconTerminal size={13} aria-hidden="true" />
                  One-time activation command
                </span>
                <CopyButton value={registration.command} what="activation command" />
              </div>
              <pre className="term m-0 max-h-44 rounded-none border-0 bg-transparent text-[12px]">
                {registration.command}
              </pre>
            </div>

            <AlertBanner tone="warning" role="note">
              <span className="font-semibold">Treat this command like a secret.</span> It
              contains a single-use activation credential. ARES shows it once and does not
              store it in this browser. Do not paste it into chats, tickets or logs.
            </AlertBanner>

            <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 rounded-xl border border-white/[0.07] bg-white/[0.02] px-3.5 py-2.5 text-[12.5px] text-slate-400">
              <span className="inline-flex items-center gap-1.5">
                <IconClock size={13} aria-hidden="true" />
                Expires in <ExpiryCountdown expiresAt={registration.expiresAt} />
              </span>
              <span>
                Valid until <span className="font-mono text-slate-300">{formatDateTime(registration.expiresAt)}</span>
              </span>
            </div>

            <ol className="space-y-2">
              {COMMAND_STEPS.map((step, index) => (
                <li key={step} className="flex items-start gap-2.5 text-[13px] text-slate-300">
                  <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-white/10 bg-white/[0.04] font-mono text-[11px] text-slate-400">
                    {index + 1}
                  </span>
                  <span className="leading-relaxed">{step}</span>
                </li>
              ))}
            </ol>

            <div className="flex flex-wrap items-center gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => void handleContinue()}
                disabled={busy}
                className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#35e0b0] px-4 py-2.5 text-[14px] font-semibold text-[#032018] transition-colors hover:bg-[#5cf0c5] disabled:cursor-not-allowed disabled:bg-white/[0.06] disabled:text-slate-500"
              >
                {continuing ? <Spinner size={14} /> : <IconCheck size={15} />}
                I’ve run the command — continue
              </button>
              <button
                type="button"
                onClick={() => {
                  setRegistration(null);
                  setRegisterError(null);
                }}
                disabled={busy}
                className="inline-flex items-center justify-center rounded-lg border border-white/10 bg-white/[0.03] px-4 py-2.5 text-[14px] font-medium text-slate-200 transition-colors hover:border-white/20 hover:text-white disabled:cursor-not-allowed disabled:opacity-50"
              >
                Register a different server
              </button>
            </div>
          </>
        ) : (
          <>
            <p className="text-[13.5px] leading-relaxed text-slate-400">
              Give this server a name. ARES returns a one-time activation command to run on the
              machine — no inbound ports are opened for ARES.
            </p>

            <form onSubmit={(event) => void handleRegister(event)} noValidate>
              <label
                htmlFor={`connect-name-${variant}`}
                className="block text-[12.5px] font-semibold text-slate-300"
              >
                Server name
              </label>
              <div className="mt-1.5 flex flex-col gap-2 sm:flex-row">
                <input
                  id={`connect-name-${variant}`}
                  ref={nameRef}
                  type="text"
                  value={name}
                  onChange={(event) => {
                    setName(event.target.value);
                    if (nameError) setNameError(null);
                  }}
                  maxLength={MAX_NAME_LENGTH + 20}
                  autoComplete="off"
                  spellCheck={false}
                  placeholder="e.g. ares-demo-1"
                  aria-invalid={nameError ? true : undefined}
                  aria-describedby={nameError ? `connect-name-error-${variant}` : undefined}
                  disabled={busy}
                  className="min-w-0 flex-1 rounded-xl border border-white/10 bg-[#05080d] px-3.5 py-2.5 text-[14px] text-slate-100 placeholder:text-slate-600 transition-colors focus:border-[#5aa7ff]/50 disabled:cursor-not-allowed disabled:opacity-60"
                />
                <button
                  type="submit"
                  disabled={busy || name.trim().length === 0}
                  className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-[#ff5b3d] px-4 py-2.5 text-[14px] font-semibold text-[#190604] transition-colors hover:bg-[#ff7057] disabled:cursor-not-allowed disabled:bg-white/[0.06] disabled:text-slate-500"
                >
                  {registering ? <Spinner size={14} /> : <IconArrowRight size={15} />}
                  Create activation command
                </button>
              </div>
              {nameError ? (
                <p
                  id={`connect-name-error-${variant}`}
                  role="alert"
                  className="mt-1.5 text-[12.5px] text-[#ffb3a3]"
                >
                  {nameError}
                </p>
              ) : (
                <p className="mt-1.5 text-[12px] text-slate-500">
                  Used only to label this server in ARES. 1–{MAX_NAME_LENGTH} characters.
                </p>
              )}
            </form>

            {registerError && (
              <AlertBanner tone="danger">
                <span className="font-semibold">Could not register the server.</span>{" "}
                {registerError}
              </AlertBanner>
            )}

            <div className="flex items-center gap-3 py-1">
              <span className="divider-fade flex-1" aria-hidden="true" />
              <span className="text-[11.5px] font-semibold uppercase tracking-[0.16em] text-slate-600">
                or
              </span>
              <span className="divider-fade flex-1" aria-hidden="true" />
            </div>

            <div className="rounded-xl border border-[#5aa7ff]/25 bg-[#5aa7ff]/[0.05] px-4 py-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-[13.5px] font-semibold text-white">
                    Demo environment
                  </div>
                  <p className="mt-1 max-w-sm text-[12.5px] leading-relaxed text-slate-400">
                    No server handy? Connect the shared demo server (
                    <span className="font-mono text-slate-300">ares-dummy</span>) and run the
                    full Detect → Explain → Approve → Verify flow.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void handleDemo()}
                  disabled={busy}
                  className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl border border-[#5aa7ff]/45 bg-[#5aa7ff]/10 px-4 py-2.5 text-[14px] font-semibold text-[#c8dfff] transition-colors hover:bg-[#5aa7ff]/20 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {demoBusy ? <Spinner size={14} /> : <IconGlobe size={15} />}
                  Connect demo server
                </button>
              </div>
              {demoError && (
                <div className="mt-3">
                  <AlertBanner tone="warning">
                    <span className="font-semibold">Demo server unavailable.</span> {demoError}
                  </AlertBanner>
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );

  if (variant === "dialog") {
    return (
      <div className="fixed inset-0 z-[70] flex items-start justify-center overflow-y-auto bg-[#02040a]/80 px-4 py-8 backdrop-blur-sm sm:py-12">
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="connect-screen-title"
          className="w-full max-w-xl"
        >
          {card}
        </div>
      </div>
    );
  }

  return (
    <main className="console-stage tone-idle">
      <div className="console-bg" aria-hidden="true" />
      <div className="mx-auto grid max-w-6xl items-start gap-10 px-5 py-10 sm:px-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,520px)] lg:gap-14 lg:py-16">
        <BrandStory />
        <div className="w-full">{card}</div>
      </div>
    </main>
  );
}
