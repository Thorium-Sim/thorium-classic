import uuid from "uuid";
import type {AIDraft, AIDraftStatus} from "../domain/AIDraft";
import {assertTransition} from "../domain/AIDraft";
import type {IAIDraftStore} from "./IAIDraftStore";
import type {LLMMessage} from "../providers/LLMProvider";

const MAX_HISTORY_TURNS = 5; // 5 user + 5 assistant = 10 messages max

class AIDraftStore implements IAIDraftStore {
  private readonly drafts = new Map<string, AIDraft>();
  private readonly history = new Map<string, LLMMessage[]>();

  private historyKey(simulatorId: string, station: string): string {
    return `${simulatorId}:${station}`;
  }

  create(draft: Omit<AIDraft, "id" | "createdAt">): AIDraft {
    const full: AIDraft = {...draft, id: uuid.v4(), createdAt: Date.now()};
    this.drafts.set(full.id, full);
    return full;
  }

  get(draftId: string): AIDraft | undefined {
    return this.drafts.get(draftId);
  }

  update(draftId: string, patch: Partial<AIDraft>): AIDraft {
    const existing = this.drafts.get(draftId);
    if (!existing) throw new Error(`AIDraft ${draftId} not found`);
    const updated: AIDraft = {...existing, ...patch};
    this.drafts.set(draftId, updated);
    return updated;
  }

  getPending(simulatorId: string, station: string): AIDraft[] {
    return Array.from(this.drafts.values()).filter(
      d =>
        d.simulatorId === simulatorId &&
        d.station === station &&
        d.status === "PENDING",
    );
  }

  hasPendingOrGenerating(simulatorId: string, station: string): boolean {
    return Array.from(this.drafts.values()).some(
      d =>
        d.simulatorId === simulatorId &&
        d.station === station &&
        (d.status === "PENDING" || d.status === "GENERATING"),
    );
  }

  resolve(
    draftId: string,
    status: AIDraftStatus,
    editedContent?: string,
  ): AIDraft {
    const draft = this.drafts.get(draftId);
    if (!draft) throw new Error(`AIDraft ${draftId} not found`);
    assertTransition(draft.status, status);
    const resolved: AIDraft = {
      ...draft,
      status,
      resolvedAt: Date.now(),
      ...(editedContent !== undefined
        ? {suggestedContent: editedContent}
        : {}),
    };
    this.drafts.set(draftId, resolved);
    return resolved;
  }

  getHistory(simulatorId: string, station: string): LLMMessage[] {
    return this.history.get(this.historyKey(simulatorId, station)) ?? [];
  }

  appendHistory(simulatorId: string, station: string, user: string, assistant: string): void {
    const key = this.historyKey(simulatorId, station);
    const current = this.history.get(key) ?? [];
    const updated = [
      ...current,
      {role: "user" as const, content: user},
      {role: "assistant" as const, content: assistant},
    ];
    // Trim to MAX_HISTORY_TURNS pairs (oldest first)
    const maxMessages = MAX_HISTORY_TURNS * 2;
    this.history.set(key, updated.length > maxMessages ? updated.slice(-maxMessages) : updated);
  }

  clearHistory(simulatorId: string, station: string): void {
    this.history.delete(this.historyKey(simulatorId, station));
  }

  reset(): void {
    this.drafts.clear();
    this.history.clear();
  }
}

// Module-level singleton — callers import this instance.
// Exposed as a class so tests can inject a fresh instance via IAIDraftStore.
export const aiDraftStore = new AIDraftStore();
export {AIDraftStore};
