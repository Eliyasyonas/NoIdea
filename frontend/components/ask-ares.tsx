"use client";

import { useEffect, useRef, type FormEvent, type KeyboardEvent } from "react";
import type { Finding, Scan } from "@/lib/api";
import { MAX_AI_TOTAL_CHARS, SUGGESTED_QUESTIONS } from "@/lib/chat";
import { shortId } from "@/lib/format";
import { displayServiceName, socketLabel } from "@/lib/risk";
import { AlertBanner, cn, severityDotClass, Spinner } from "@/components/ui";
import { AiText } from "@/components/ai-text";
import { AresOrb, ThinkingDots } from "@/components/ai-orb";
import {
  IconArrowRight,
  IconChat,
  IconRefresh,
  IconX,
} from "@/components/icons";

export interface ChatMessage {
  id: string;
  role: "USER" | "ASSISTANT";
  content: string;
  referencedFindingIds?: string[];
}

export interface ChatError {
  message: string;
  prompt: string;
}

interface AskAresProps {
  scan: Scan | null;
  scanning: boolean;
  findings: Finding[];
  messages: ChatMessage[];
  input: string;
  sending: boolean;
  pendingPrompt: string | null;
  error: ChatError | null;
  focusSignal: number;
  variant: "rail" | "sheet";
  onInputChange: (value: string) => void;
  onSend: (prompt: string) => void;
  onRetry: () => void;
  onClear: () => void;
  onInspectFinding: (findingId: string) => void;
  onClose?: () => void;
}

export function AskAres({
  scan,
  scanning,
  findings,
  messages,
  input,
  sending,
  pendingPrompt,
  error,
  focusSignal,
  variant,
  onInputChange,
  onSend,
  onRetry,
  onClear,
  onInspectFinding,
  onClose,
}: AskAresProps) {
  const inputRef = useRef<HTMLTextAreaElement | null>(null);
  const endRef = useRef<HTMLDivElement | null>(null);
  const byId = new Map(findings.map((finding) => [finding.findingId, finding]));
  const ready = scan !== null;
  const canSend = ready && !sending && input.trim().length > 0;

  useEffect(() => {
    if (focusSignal === 0) return;
    const node = inputRef.current;
    if (!node) return;
    node.focus({ preventScroll: true });
    node.scrollIntoView({
      block: "nearest",
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
        ? "auto"
        : "smooth",
    });
  }, [focusSignal]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: "nearest" });
  }, [messages.length, sending, pendingPrompt]);

  const submit = (event?: FormEvent) => {
    event?.preventDefault();
    if (!canSend) return;
    onSend(input);
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      if (canSend) onSend(input);
    }
  };

  const placeholder = !ready
    ? scanning
      ? "Scan in progress — chat unlocks when the scan finishes."
      : "Run a scan first to ask ARES about it."
    : "Ask about this scan… (Enter to send, Shift+Enter for a new line)";

  return (
    <section
      className={cn(
        "surface flex min-h-0 flex-col overflow-hidden",
        variant === "rail"
          ? "h-[calc(100vh-6.75rem)] max-h-[820px] min-h-[480px]"
          : "h-[84vh] max-h-[720px] rounded-b-none",
      )}
      aria-label="Ask ARES"
    >
      <header className="flex flex-wrap items-start justify-between gap-3 border-b border-white/[0.07] px-4 py-3.5">
        <div className="min-w-0">
          <div className="flex items-center gap-2.5">
            <AresOrb size={26} thinking={sending} />
            <h2 className="whitespace-nowrap font-display text-[17px] font-bold text-white">
              Ask ARES
            </h2>
          </div>
          <p className="mt-0.5 text-[12px] leading-snug text-slate-500">
            Grounded in the exact scan shown on this page.
          </p>
        </div>
        <div className="flex shrink-0 flex-wrap items-center justify-end gap-1.5">
          {scan ? (
            <span
              className="rounded-full border border-[#5aa7ff]/35 bg-[#5aa7ff]/10 px-2 py-0.5 font-mono text-[11.5px] text-[#b3d4ff]"
              title={`Exact scan context: ${scan.scanId}`}
            >
              Exact scan · {shortId(scan.scanId)} · {findings.length}{" "}
              {findings.length === 1 ? "finding" : "findings"}
            </span>
          ) : (
            <span className="rounded-full border border-white/10 bg-white/[0.03] px-2 py-0.5 text-[11.5px] text-slate-500">
              {scanning ? "Scan running…" : "No scan yet"}
            </span>
          )}
          {messages.length > 0 && !sending && (
            <button
              type="button"
              onClick={onClear}
              className="rounded-md border border-white/10 bg-white/[0.03] px-2 py-1 text-[11.5px] font-medium text-slate-400 transition-colors hover:border-white/20 hover:text-white"
            >
              Clear
            </button>
          )}
          {variant === "sheet" && onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Ask ARES"
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/10 bg-white/[0.03] text-slate-300 transition-colors hover:border-white/20 hover:text-white"
            >
              <IconX size={15} />
            </button>
          )}
        </div>
      </header>

      <div className="min-h-0 flex-1 space-y-3 overflow-y-auto overscroll-contain px-4 py-4">
        {messages.length === 0 && !sending && (
          <div className="rounded-2xl border border-white/[0.07] bg-white/[0.02] px-4 py-4">
            <div className="flex items-center gap-2.5">
              <AresOrb size={34} className="shrink-0" />
              <div>
                <div className="text-[14px] font-semibold text-white">
                  Ask about this scan in plain English.
                </div>
                <div className="text-[12px] text-slate-500">
                  Answers come from exact finding IDs — never from other scans or guesses.
                </div>
              </div>
            </div>
            <p className="mt-3 text-[13px] leading-relaxed text-slate-400">
              {ready
                ? "Try one of the suggestions below, or ask your own question about a finding, a fix or what to do next."
                : scanning
                  ? "ARES will be ready to answer questions about this scan as soon as it finishes."
                  : "Run a scan and ARES can explain what was found, why it matters and what approving a fix will do."}
            </p>
          </div>
        )}

        {messages.map((message) =>
          message.role === "USER" ? (
            <div key={message.id} className="flex justify-end">
              <div className="max-w-[88%] whitespace-pre-wrap break-words rounded-2xl rounded-br-md border border-white/15 bg-white/[0.07] px-3.5 py-2.5 text-[13.5px] leading-relaxed text-slate-100">
                {message.content}
              </div>
            </div>
          ) : (
            <div key={message.id} className="flex items-start gap-2.5">
              <span className="mt-0.5 shrink-0">
                <AresOrb size={26} />
              </span>
              <div className="min-w-0 max-w-[92%]">
                <div className="anim-rise ai-bubble break-words rounded-2xl rounded-bl-md border border-white/[0.08] bg-[#0b1018] px-3.5 py-2.5 text-[13.5px] leading-relaxed text-slate-200">
                  <AiText text={message.content} dense />
                </div>
                {message.referencedFindingIds && message.referencedFindingIds.length > 0 && (
                  <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                    <span className="text-[11.5px] text-slate-500">Referenced:</span>
                    {message.referencedFindingIds.map((id) => {
                      const finding = byId.get(id);
                      if (!finding) return null;
                      return (
                        <button
                          key={id}
                          type="button"
                          onClick={() => onInspectFinding(finding.findingId)}
                          title={`View finding ${finding.findingId}`}
                          className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.04] px-2 py-0.5 text-[12px] font-medium text-slate-300 transition-colors hover:border-white/25 hover:text-white"
                        >
                          <span
                            className={cn(
                              "h-1.5 w-1.5 rounded-full",
                              severityDotClass(finding.severity),
                            )}
                          />
                          {displayServiceName(finding.serviceName)} · {socketLabel(finding)}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          ),
        )}

        {sending && pendingPrompt && (
          <>
            <div className="flex justify-end">
              <div className="max-w-[88%] whitespace-pre-wrap break-words rounded-2xl rounded-br-md border border-white/15 bg-white/[0.07] px-3.5 py-2.5 text-[13.5px] leading-relaxed text-slate-100">
                {pendingPrompt}
              </div>
            </div>
            <div className="flex items-start gap-2.5">
              <span className="mt-0.5 shrink-0">
                <AresOrb size={26} thinking />
              </span>
              <div className="flex items-center gap-2.5 rounded-2xl rounded-bl-md border border-white/[0.08] bg-[#0b1018] px-3.5 py-3 text-[13px] text-slate-400">
                <span className="inline-flex items-center gap-1 text-[#b3d4ff]" aria-hidden="true">
                  <ThinkingDots />
                </span>
                Reviewing the exact scan evidence…
              </div>
            </div>
          </>
        )}

        {error && !sending && (
          <AlertBanner tone="warning">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span>
                <span className="font-semibold">ARES couldn’t answer that.</span> {error.message}
              </span>
              <button
                type="button"
                onClick={onRetry}
                className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/[0.04] px-3 py-1.5 text-[12.5px] font-medium text-slate-100 transition-colors hover:border-white/25"
              >
                <IconRefresh size={13} />
                Try again
              </button>
            </div>
            <p className="mt-1.5 text-[12.5px] opacity-80">
              Your question is kept in the box. Findings, fixes and verification still work.
            </p>
          </AlertBanner>
        )}

        <div ref={endRef} />
      </div>

      <div className="border-t border-white/[0.07] bg-[#070b11]/60 px-4 pb-4 pt-3">
        {ready && (
          <div
            className="mb-3 flex gap-1.5 overflow-x-auto pb-1"
            style={{ scrollbarWidth: "none" }}
            aria-label="Suggested questions"
          >
            {SUGGESTED_QUESTIONS.map((question) => (
              <button
                key={question}
                type="button"
                onClick={() => onSend(question)}
                disabled={!ready || sending}
                className="shrink-0 whitespace-nowrap rounded-full border border-white/10 bg-white/[0.03] px-3 py-1.5 text-[12px] font-medium text-slate-300 transition-colors hover:border-[#5aa7ff]/40 hover:bg-[#5aa7ff]/10 hover:text-white disabled:cursor-not-allowed disabled:opacity-50"
              >
                {question}
              </button>
            ))}
          </div>
        )}
        <form onSubmit={submit} className="flex items-end gap-2">
          <label htmlFor={`ask-ares-input-${variant}`} className="sr-only">
            Ask ARES about this scan
          </label>
          <textarea
            id={`ask-ares-input-${variant}`}
            ref={inputRef}
            value={input}
            onChange={(event) => onInputChange(event.target.value)}
            onKeyDown={handleKeyDown}
            rows={2}
            maxLength={MAX_AI_TOTAL_CHARS}
            disabled={!ready || sending}
            placeholder={placeholder}
            className="max-h-32 min-h-[46px] flex-1 resize-none rounded-xl border border-white/10 bg-[#05080d] px-3.5 py-2.5 text-[13.5px] leading-relaxed text-slate-100 placeholder:text-slate-600 transition-colors focus:border-[#5aa7ff]/50 disabled:cursor-not-allowed disabled:opacity-60"
          />
          <button
            type="submit"
            disabled={!canSend}
            aria-label="Send question"
            className={cn(
              "inline-flex h-[46px] shrink-0 items-center gap-1.5 rounded-xl px-3.5 text-[13px] font-semibold transition-colors",
              canSend
                ? "bg-[#ff5b3d] text-[#190604] hover:bg-[#ff7057]"
                : "cursor-not-allowed border border-white/10 bg-white/[0.04] text-slate-500",
            )}
          >
            {sending ? <Spinner size={14} /> : <IconArrowRight size={15} />}
            <span className="hidden sm:inline">Send</span>
          </button>
        </form>
        <div className="mt-2 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-[11.5px] text-slate-500">
          <span className="inline-flex items-center gap-1.5">
            <IconChat size={12} />
            AI explains. Rules classify. You approve. Chat never sends commands.
          </span>
          {input.length > 28000 && (
            <span className="font-mono">
              {input.length}/{MAX_AI_TOTAL_CHARS}
            </span>
          )}
        </div>
      </div>
    </section>
  );
}
