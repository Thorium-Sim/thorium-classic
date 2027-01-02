import type {AIDraft, AIDraftStatus} from "../domain/AIDraft";
import type {LLMMessage} from "../providers/LLMProvider";

export interface IAIDraftStore {
  create(draft: Omit<AIDraft, "id" | "createdAt">): AIDraft;
  get(draftId: string): AIDraft | undefined;
  update(draftId: string, patch: Partial<AIDraft>): AIDraft;
  getPending(simulatorId: string, station: string): AIDraft[];
  hasPendingOrGenerating(simulatorId: string, station: string): boolean;
  resolve(
    draftId: string,
    status: AIDraftStatus,
    editedContent?: string,
  ): AIDraft;
  // Conversation history — runtime only, resets with server restart
  getHistory(simulatorId: string, station: string): LLMMessage[];
  appendHistory(simulatorId: string, station: string, user: string, assistant: string): void;
  clearHistory(simulatorId: string, station: string): void;
  reset(): void; // test isolation
}
