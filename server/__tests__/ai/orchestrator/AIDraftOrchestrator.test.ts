import {AIDraftOrchestrator} from "../../../ai/orchestrator/AIDraftOrchestrator";
import {AIDraftStore} from "../../../ai/store/AIDraftStore";
import {FakeLLMProvider} from "../../../ai/providers/FakeLLMProvider";
import {DEFAULT_SYSTEM_PROMPT} from "../../../ai/domain/PromptRenderer";
import type {AIDraft} from "../../../ai/domain/AIDraft";

const ctx = {
  crewName: "Lucas Bywater",
  crewRole: "SickBay",
  shipName: "USS Cassini",
  stardate: "2026.1231",
  shipStatus: "Damaged systems: Medical Scanner.",
};

const opts = (extra: Record<string, any> = {}) => ({
  simulatorId: "sim-1",
  station: "SickBay",
  originalSender: "Navigation",
  incomingMessage: "Doctor, I need help.",
  systemPrompt: DEFAULT_SYSTEM_PROMPT,
  context: ctx,
  onUpdate: (_draft: AIDraft) => {},
  ...extra,
});

describe("AIDraftOrchestrator", () => {
  it("emits GENERATING then PENDING on happy path", async () => {
    const store = new AIDraftStore();
    const llm = new FakeLLMProvider("happy");
    const orc = new AIDraftOrchestrator(store, llm);

    const updates: AIDraft[] = [];
    await orc.generateDraft(opts({onUpdate: (d: AIDraft) => updates.push(d)}));

    expect(updates[0].status).toBe("GENERATING");
    expect(updates[1].status).toBe("PENDING");
    expect(updates[1].suggestedContent).toBeTruthy();
    expect(updates[1].flagged).toBe(false);
  });

  it("emits GENERATING then FAILED on provider error", async () => {
    const store = new AIDraftStore();
    const llm = new FakeLLMProvider("error");
    const orc = new AIDraftOrchestrator(store, llm);

    const updates: AIDraft[] = [];
    await orc.generateDraft(opts({onUpdate: (d: AIDraft) => updates.push(d)}));

    expect(updates[0].status).toBe("GENERATING");
    expect(updates[1].status).toBe("FAILED");
    expect(updates[1].suggestedContent).toContain("unavailable");
  });

  it("sets flagged=true on injection sentinel", async () => {
    const store = new AIDraftStore();
    const llm = new FakeLLMProvider("injection");
    const orc = new AIDraftOrchestrator(store, llm);

    const updates: AIDraft[] = [];
    await orc.generateDraft(opts({onUpdate: (d: AIDraft) => updates.push(d)}));

    expect(updates[1].status).toBe("PENDING");
    expect(updates[1].flagged).toBe(true);
  });

  it("approveDraft transitions to APPROVED", async () => {
    const store = new AIDraftStore();
    const llm = new FakeLLMProvider("happy");
    const orc = new AIDraftOrchestrator(store, llm);

    const updates: AIDraft[] = [];
    await orc.generateDraft(opts({onUpdate: (d: AIDraft) => updates.push(d)}));

    const pending = updates[1];
    const resolved = orc.approveDraft(pending.id);
    expect(resolved.status).toBe("APPROVED");
  });

  it("approveDraft with editedContent transitions to EDITED", async () => {
    const store = new AIDraftStore();
    const llm = new FakeLLMProvider("happy");
    const orc = new AIDraftOrchestrator(store, llm);

    const updates: AIDraft[] = [];
    await orc.generateDraft(opts({onUpdate: (d: AIDraft) => updates.push(d)}));

    const resolved = orc.approveDraft(updates[1].id, "My edited reply");
    expect(resolved.status).toBe("EDITED");
    expect(resolved.suggestedContent).toBe("My edited reply");
  });

  it("declineDraft transitions to DECLINED", async () => {
    const store = new AIDraftStore();
    const llm = new FakeLLMProvider("happy");
    const orc = new AIDraftOrchestrator(store, llm);

    const updates: AIDraft[] = [];
    await orc.generateDraft(opts({onUpdate: (d: AIDraft) => updates.push(d)}));

    const resolved = orc.declineDraft(updates[1].id);
    expect(resolved.status).toBe("DECLINED");
  });

  it("approveDraft appends history", async () => {
    const store = new AIDraftStore();
    const llm = new FakeLLMProvider("happy");
    const orc = new AIDraftOrchestrator(store, llm);

    const updates: AIDraft[] = [];
    await orc.generateDraft(opts({onUpdate: (d: AIDraft) => updates.push(d)}));
    orc.approveDraft(updates[1].id);

    const history = store.getHistory("sim-1", "SickBay");
    expect(history.length).toBe(2);
    expect(history[0].role).toBe("user");
    expect(history[1].role).toBe("assistant");
  });

  it("declineDraft does NOT append history", async () => {
    const store = new AIDraftStore();
    const llm = new FakeLLMProvider("happy");
    const orc = new AIDraftOrchestrator(store, llm);

    const updates: AIDraft[] = [];
    await orc.generateDraft(opts({onUpdate: (d: AIDraft) => updates.push(d)}));
    orc.declineDraft(updates[1].id);

    expect(store.getHistory("sim-1", "SickBay")).toHaveLength(0);
  });

  it("history is injected into subsequent LLM calls", async () => {
    const store = new AIDraftStore();
    // Pre-seed history
    store.appendHistory("sim-1", "SickBay", "previous msg", "previous reply");

    const capturedMessages: any[] = [];
    const capturingLLM = {
      generateDraft: async (messages: any[]) => {
        capturedMessages.push(...messages);
        return "new reply";
      },
    };
    const orc = new AIDraftOrchestrator(store, capturingLLM as any);

    const updates: AIDraft[] = [];
    await orc.generateDraft(opts({onUpdate: (d: AIDraft) => updates.push(d)}));

    // Should be: [system, user(history), assistant(history), user(new)]
    expect(capturedMessages.length).toBe(4);
    expect(capturedMessages[1]).toEqual({role: "user", content: "previous msg"});
    expect(capturedMessages[2]).toEqual({role: "assistant", content: "previous reply"});
    expect(capturedMessages[3].role).toBe("user");
  });

  it("autonomousMode stub still resolves to PENDING", async () => {
    const store = new AIDraftStore();
    const llm = new FakeLLMProvider("happy");
    const orc = new AIDraftOrchestrator(store, llm);

    const updates: AIDraft[] = [];
    await orc.generateDraft(opts({autonomousMode: true, onUpdate: (d: AIDraft) => updates.push(d)}));

    // Seam exists but logic is deferred — should still be PENDING
    expect(updates[1].status).toBe("PENDING");
  });
});
