import {OllamaProvider} from "./providers/OllamaProvider";
import {FakeLLMProvider} from "./providers/FakeLLMProvider";
import type {LLMProvider} from "./providers/LLMProvider";
import {aiDraftStore} from "./store/AIDraftStore";
import {AIDraftOrchestrator} from "./orchestrator/AIDraftOrchestrator";
import App from "../app";

// Lazy provider — created on first call so App.init() has already restored
// ollamaConfig from the snapshot before we read it.
// To add a new provider: implement LLMProvider, add a branch here.
let _llmProvider: LLMProvider | null = null;

function getLLMProvider() {
  if (_llmProvider) return _llmProvider;
  const useFake = process.env.AI_PROVIDER === "fake";
  if (useFake) {
    _llmProvider = new FakeLLMProvider();
    console.log("[AI Crew] Provider: Fake (AI_PROVIDER=fake)");
  } else {
    const cfg = App.ollamaConfig ?? {url: "http://localhost:11434", model: "llama3.2"};
    _llmProvider = new OllamaProvider({
      baseUrl: cfg.url,
      model: cfg.model,
      timeoutMs: process.env.OLLAMA_TIMEOUT_MS
        ? parseInt(process.env.OLLAMA_TIMEOUT_MS, 10)
        : undefined,
    });
    console.log(`[AI Crew] Provider: Ollama  url=${cfg.url}  model=${cfg.model}`);
  }
  return _llmProvider;
}

export const orchestrator = new AIDraftOrchestrator(aiDraftStore, {
  generateDraft: (messages) => getLLMProvider().generateDraft(messages),
});
export {aiDraftStore};
