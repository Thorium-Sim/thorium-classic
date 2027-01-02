import type {LLMProvider} from "../providers/LLMProvider";
import {LLMProviderError} from "../providers/LLMProvider";
import type {IAIDraftStore} from "../store/IAIDraftStore";
import type {AIDraft} from "../domain/AIDraft";
import {renderMessages} from "../domain/PromptRenderer";
import type {PromptContext} from "../domain/PromptContext";

const INJECTION_SENTINEL = "[OUT_OF_CHARACTER]";

interface GenerateDraftOpts {
  simulatorId: string;
  station: string;
  originalSender: string;
  incomingMessage: string;
  systemPrompt: string;
  context: PromptContext;
  autonomousMode?: boolean; // seam — logic deferred to reflection milestone
  onUpdate: (draft: AIDraft) => void;
}

export class AIDraftOrchestrator {
  constructor(
    private readonly store: IAIDraftStore,
    private readonly llm: LLMProvider,
  ) {}

  async generateDraft(opts: GenerateDraftOpts): Promise<void> {
    const {
      simulatorId,
      station,
      originalSender,
      incomingMessage,
      systemPrompt,
      context,
      autonomousMode = false,
      onUpdate,
    } = opts;

    // Create GENERATING placeholder immediately — FD sees spinner before LLM responds
    const draft = this.store.create({
      simulatorId,
      station,
      originalSender,
      incomingMessage,
      suggestedContent: "",
      status: "GENERATING",
      flagged: false,
    });
    onUpdate(draft);

    try {
      // Inject conversation history between system message and current user message
      const history = this.store.getHistory(simulatorId, station);
      const messages = renderMessages(systemPrompt, context, incomingMessage, history);
      const content = await this.llm.generateDraft(messages);
      const flagged = content.includes(INJECTION_SENTINEL);

      const updated = this.store.update(draft.id, {
        status: "PENDING",
        suggestedContent: content,
        flagged,
      });

      // Autonomous mode seam — reflection guard logic deferred to next milestone
      if (autonomousMode) {
        // TODO: run reflection guard; if passes → AUTO_APPROVED + send; else → FALLBACK_SENT / ESCALATED
        // For now fall through to PENDING so FD still reviews
      }

      onUpdate(updated);
    } catch (err) {
      const errorMsg =
        err instanceof LLMProviderError
          ? `AI unavailable: ${err.message}. Please respond manually.`
          : "AI unavailable. Please respond manually.";
      const failed = this.store.update(draft.id, {
        status: "FAILED",
        suggestedContent: errorMsg,
        resolvedAt: Date.now(),
      });
      onUpdate(failed);
    }
  }

  approveDraft(draftId: string, editedContent?: string): AIDraft {
    const draft = this.store.get(draftId);
    if (!draft) throw new Error(`AIDraft ${draftId} not found`);
    const status = editedContent !== undefined ? "EDITED" : "APPROVED";
    const resolved = this.store.resolve(draftId, status, editedContent);
    // Append to conversation history so future responses have context
    this.store.appendHistory(
      draft.simulatorId,
      draft.station,
      draft.incomingMessage,
      resolved.suggestedContent,
    );
    return resolved;
  }

  declineDraft(draftId: string): AIDraft {
    // Declined responses are NOT appended to history
    return this.store.resolve(draftId, "DECLINED");
  }
}
