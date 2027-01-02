export interface LLMMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

export interface LLMProvider {
  generateDraft(messages: LLMMessage[]): Promise<string>;
}

export class LLMProviderError extends Error {
  constructor(
    message: string,
    public readonly code?: string,
  ) {
    super(message);
    this.name = "LLMProviderError";
  }
}

export class LLMTimeoutError extends LLMProviderError {
  constructor() {
    super("LLM request timed out after configured timeout", "TIMEOUT");
    this.name = "LLMTimeoutError";
  }
}

export class LLMQuotaError extends LLMProviderError {
  constructor() {
    super("LLM quota or rate limit exceeded", "QUOTA");
    this.name = "LLMQuotaError";
  }
}
