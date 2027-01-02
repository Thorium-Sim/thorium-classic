import {buildPromptContext, getAIConfig} from "../../../ai/adapters/SimulatorAdapter";

const baseState = {
  simulators: [
    {
      id: "sim-1",
      name: "USS Cassini",
      aiStations: {
        SickBay: {
          enabled: true,
          systemPrompt: "You are {crewName}...",
          takenOver: false,
          autonomousMode: false,
          fallbackResponses: [],
        },
      },
    },
  ],
  systems: [
    {simulatorId: "sim-1", name: "Medical Scanner", damage: {damaged: true}},
    {simulatorId: "sim-1", name: "Engines", damage: {damaged: false}},
  ],
  crew: [
    {simulatorId: "sim-1", fullName: "Lucas Bywater", position: "SickBay"},
  ],
};

describe("getAIConfig", () => {
  it("returns config when station exists", () => {
    const cfg = getAIConfig("sim-1", "SickBay", baseState as any);
    expect(cfg?.enabled).toBe(true);
  });

  it("returns null for unknown station", () => {
    expect(getAIConfig("sim-1", "Bridge", baseState as any)).toBeNull();
  });

  it("returns null for unknown simulator", () => {
    expect(getAIConfig("unknown", "SickBay", baseState as any)).toBeNull();
  });

  it("handles simulator with no aiStations (old snapshot)", () => {
    const state = {...baseState, simulators: [{id: "sim-1", name: "USS Cassini"}]};
    expect(getAIConfig("sim-1", "SickBay", state as any)).toBeNull();
  });
});

describe("buildPromptContext", () => {
  it("populates crew name and role from crew array", () => {
    const ctx = buildPromptContext("sim-1", "SickBay", baseState as any);
    expect(ctx.crewName).toBe("Lucas Bywater");
    expect(ctx.crewRole).toBe("SickBay");
  });

  it("falls back to station name when no matching crew", () => {
    const state = {...baseState, crew: []};
    const ctx = buildPromptContext("sim-1", "SickBay", state as any);
    expect(ctx.crewName).toBe("SickBay");
    expect(ctx.crewRole).toBe("SickBay");
  });

  it("populates ship name from simulator", () => {
    const ctx = buildPromptContext("sim-1", "SickBay", baseState as any);
    expect(ctx.shipName).toBe("USS Cassini");
  });

  it("populates shipStatus from damaged systems", () => {
    const ctx = buildPromptContext("sim-1", "SickBay", baseState as any);
    expect(ctx.shipStatus).toContain("Medical Scanner");
    expect(ctx.shipStatus).not.toContain("Engines");
  });

  it("stardate matches YYYY.MMDD pattern", () => {
    const ctx = buildPromptContext("sim-1", "SickBay", baseState as any);
    expect(ctx.stardate).toMatch(/^\d{4}\.\d{4}$/);
  });
});
