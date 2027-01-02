import type {LLMMessage, LLMProvider} from "./LLMProvider";
import {LLMProviderError, LLMQuotaError, LLMTimeoutError} from "./LLMProvider";

const DEFAULT_BASE_URL = "http://localhost:11434";
const DEFAULT_MODEL = "llama3.2";
const DEFAULT_TIMEOUT_MS = 30_000;
const MAX_TOKENS = 300;

interface OllamaOptions {
  baseUrl?: string;
  model?: string;
  timeoutMs?: number;
}

export class OllamaProvider implements LLMProvider {
  private readonly baseUrl: string;
  private readonly model: string;
  private readonly timeoutMs: number;

  constructor(opts: OllamaOptions = {}) {
    this.baseUrl = opts.baseUrl ?? DEFAULT_BASE_URL;
    this.model = opts.model ?? DEFAULT_MODEL;
    this.timeoutMs = opts.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  }

  async generateDraft(messages: LLMMessage[]): Promise<string> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);

    try {
      const res = await fetch(`${this.baseUrl}/api/chat`, {
        method: "POST",
        headers: {"Content-Type": "application/json"},
        signal: controller.signal,
        body: JSON.stringify({
          model: this.model,
          messages,
          stream: false,
          options: {num_predict: MAX_TOKENS},
        }),
      });

      if (res.status === 429) throw new LLMQuotaError();
      if (!res.ok) {
        throw new LLMProviderError(
          `Ollama returned ${res.status}: ${res.statusText}`,
          `HTTP_${res.status}`,
        );
      }

      const data: any = await res.json();
      const raw: string = data?.message?.content ?? "";
      return normalizeReply(raw);
    } catch (err: any) {
      if (err?.name === "AbortError") throw new LLMTimeoutError();
      if (err instanceof LLMProviderError) throw err;
      throw new LLMProviderError(
        `Ollama request failed: ${err?.message ?? String(err)}`,
        "NETWORK",
      );
    } finally {
      clearTimeout(timer);
    }
  }
}

function normalizeReply(raw: string): string {
  return (
    raw
      .trim()
      // Strip markdown code fences
      .replace(/^```[\s\S]*?```$/m, s =>
        s.slice(3, s.length - 3).trim(),
      )
      // Strip leading "As CMO Bywater:" / "Here is..." preamble the model sometimes adds
      .replace(/^(here is|here's|as [\w\s,]+:)\s*/i, "")
      // Hard cap to avoid runaway responses within token budget
      .slice(0, 1500)
  );
}
