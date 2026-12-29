import type { AiMessage } from "@/lib/api";

export const MAX_AI_MESSAGES = 50;
export const MAX_AI_TOTAL_CHARS = 30000;

export const SUGGESTED_QUESTIONS = [
  "What is riskiest?",
  "Why does SSH matter?",
  "What should I fix first?",
  "What is safe to ignore?",
] as const;

export type ChatPayloadResult =
  | { ok: true; messages: AiMessage[] }
  | { ok: false; error: string };

export function buildChatPayload(history: AiMessage[]): ChatPayloadResult {
  let trimmed = history.filter((message) => message.content.trim().length > 0);
  if (trimmed.length === 0) {
    return { ok: false, error: "Type a question first." };
  }
  if (trimmed.length > MAX_AI_MESSAGES) {
    trimmed = trimmed.slice(trimmed.length - MAX_AI_MESSAGES);
  }
  while (trimmed.length > 1 && trimmed[0].role !== "USER") {
    trimmed = trimmed.slice(1);
  }
  const totalChars = () =>
    trimmed.reduce((sum, message) => sum + message.content.length, 0);
  while (trimmed.length > 1 && totalChars() > MAX_AI_TOTAL_CHARS) {
    trimmed = trimmed.slice(1);
    while (trimmed.length > 1 && trimmed[0].role !== "USER") {
      trimmed = trimmed.slice(1);
    }
  }
  if (totalChars() > MAX_AI_TOTAL_CHARS) {
    return {
      ok: false,
      error: "Your message is too long. Keep it under 30,000 characters.",
    };
  }
  if (!trimmed.some((message) => message.role === "USER")) {
    return { ok: false, error: "Ask a question to start the chat." };
  }
  return { ok: true, messages: trimmed };
}
