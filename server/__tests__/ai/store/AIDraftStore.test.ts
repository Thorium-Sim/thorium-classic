import {AIDraftStore} from "../../../ai/store/AIDraftStore";

const makeStore = () => new AIDraftStore();

const baseDraft = {
  simulatorId: "sim-1",
  station: "SickBay",
  originalSender: "Navigation",
  incomingMessage: "Doctor, help!",
  suggestedContent: "",
  status: "GENERATING" as const,
  flagged: false,
};

describe("AIDraftStore", () => {
  it("creates a draft with id and createdAt", () => {
    const store = makeStore();
    const draft = store.create(baseDraft);
    expect(draft.id).toBeTruthy();
    expect(draft.createdAt).toBeLessThanOrEqual(Date.now());
    expect(draft.status).toBe("GENERATING");
  });

  it("retrieves a draft by id", () => {
    const store = makeStore();
    const draft = store.create(baseDraft);
    expect(store.get(draft.id)).toEqual(draft);
  });

  it("returns undefined for unknown id", () => {
    expect(makeStore().get("nope")).toBeUndefined();
  });

  it("updates a draft", () => {
    const store = makeStore();
    const draft = store.create(baseDraft);
    const updated = store.update(draft.id, {status: "PENDING", suggestedContent: "Reply text"});
    expect(updated.status).toBe("PENDING");
    expect(updated.suggestedContent).toBe("Reply text");
  });

  it("throws when updating unknown draft", () => {
    expect(() => makeStore().update("nope", {status: "PENDING"})).toThrow();
  });

  it("resolves a draft and sets resolvedAt", () => {
    const store = makeStore();
    const draft = store.create(baseDraft);
    store.update(draft.id, {status: "PENDING"});
    const resolved = store.resolve(draft.id, "APPROVED");
    expect(resolved.status).toBe("APPROVED");
    expect(resolved.resolvedAt).toBeDefined();
  });

  it("resolves with edited content", () => {
    const store = makeStore();
    const draft = store.create(baseDraft);
    store.update(draft.id, {status: "PENDING"});
    const resolved = store.resolve(draft.id, "EDITED", "Edited reply");
    expect(resolved.status).toBe("EDITED");
    expect(resolved.suggestedContent).toBe("Edited reply");
  });

  it("throws on invalid transition", () => {
    const store = makeStore();
    const draft = store.create(baseDraft);
    expect(() => store.resolve(draft.id, "APPROVED")).toThrow();
  });

  it("reports hasPendingOrGenerating correctly", () => {
    const store = makeStore();
    expect(store.hasPendingOrGenerating("sim-1", "SickBay")).toBe(false);
    store.create(baseDraft);
    expect(store.hasPendingOrGenerating("sim-1", "SickBay")).toBe(true);
    expect(store.hasPendingOrGenerating("sim-1", "Bridge")).toBe(false);
  });

  it("reset clears all drafts", () => {
    const store = makeStore();
    store.create(baseDraft);
    store.reset();
    expect(store.hasPendingOrGenerating("sim-1", "SickBay")).toBe(false);
  });
});

describe("AIDraftStore — conversation history", () => {
  it("returns empty array for unknown station", () => {
    const store = makeStore();
    expect(store.getHistory("sim-1", "SickBay")).toEqual([]);
  });

  it("appends user + assistant pair", () => {
    const store = makeStore();
    store.appendHistory("sim-1", "SickBay", "My arm hurts.", "Report to sickbay.");
    const h = store.getHistory("sim-1", "SickBay");
    expect(h).toHaveLength(2);
    expect(h[0]).toEqual({role: "user", content: "My arm hurts."});
    expect(h[1]).toEqual({role: "assistant", content: "Report to sickbay."});
  });

  it("maintains order (oldest first)", () => {
    const store = makeStore();
    store.appendHistory("sim-1", "SickBay", "msg1", "reply1");
    store.appendHistory("sim-1", "SickBay", "msg2", "reply2");
    const h = store.getHistory("sim-1", "SickBay");
    expect(h[0].content).toBe("msg1");
    expect(h[2].content).toBe("msg2");
  });

  it("trims to MAX_HISTORY_TURNS * 2 messages (oldest dropped)", () => {
    const store = makeStore();
    for (let i = 0; i < 7; i++) {
      store.appendHistory("sim-1", "SickBay", `user${i}`, `assistant${i}`);
    }
    const h = store.getHistory("sim-1", "SickBay");
    expect(h.length).toBeLessThanOrEqual(10);
    // Most recent entries should be last
    expect(h[h.length - 1].content).toBe("assistant6");
  });

  it("isolates history per station", () => {
    const store = makeStore();
    store.appendHistory("sim-1", "SickBay", "sick msg", "sick reply");
    expect(store.getHistory("sim-1", "Bridge")).toEqual([]);
  });

  it("clearHistory removes history for that station only", () => {
    const store = makeStore();
    store.appendHistory("sim-1", "SickBay", "msg", "reply");
    store.appendHistory("sim-1", "Bridge", "msg2", "reply2");
    store.clearHistory("sim-1", "SickBay");
    expect(store.getHistory("sim-1", "SickBay")).toEqual([]);
    expect(store.getHistory("sim-1", "Bridge")).toHaveLength(2);
  });

  it("reset clears history too", () => {
    const store = makeStore();
    store.appendHistory("sim-1", "SickBay", "msg", "reply");
    store.reset();
    expect(store.getHistory("sim-1", "SickBay")).toEqual([]);
  });
});
