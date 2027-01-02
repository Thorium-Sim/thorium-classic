import {renderMessages, DEFAULT_SYSTEM_PROMPT} from "../../../ai/domain/PromptRenderer";
import type {PromptContext} from "../../../ai/domain/PromptContext";

const ctx: PromptContext = {
  crewName: "Lucas Bywater",
  crewRole: "SickBay",
  shipName: "USS Cassini",
  stardate: "2026.1231",
  shipStatus: "Damaged systems: Medical Scanner.",
};

describe("renderMessages", () => {
  it("produces a system message and a user message with no history", () => {
    const msgs = renderMessages(DEFAULT_SYSTEM_PROMPT, ctx, "Doctor, I feel ill.");
    expect(msgs).toHaveLength(2);
    expect(msgs[0].role).toBe("system");
    expect(msgs[1].role).toBe("user");
    expect(msgs[1].content).toBe("Doctor, I feel ill.");
  });

  it("injects history between system and user messages", () => {
    const history = [
      {role: "user" as const, content: "prev user"},
      {role: "assistant" as const, content: "prev assistant"},
    ];
    const msgs = renderMessages(DEFAULT_SYSTEM_PROMPT, ctx, "new message", history);
    expect(msgs).toHaveLength(4);
    expect(msgs[0].role).toBe("system");
    expect(msgs[1]).toEqual({role: "user", content: "prev user"});
    expect(msgs[2]).toEqual({role: "assistant", content: "prev assistant"});
    expect(msgs[3]).toEqual({role: "user", content: "new message"});
  });

  it("empty history produces same result as no history", () => {
    const withEmpty = renderMessages(DEFAULT_SYSTEM_PROMPT, ctx, "ping", []);
    const withNone = renderMessages(DEFAULT_SYSTEM_PROMPT, ctx, "ping");
    expect(withEmpty).toEqual(withNone);
  });

  it("substitutes all context variables", () => {
    const system = renderMessages(DEFAULT_SYSTEM_PROMPT, ctx, "ping")[0].content;
    expect(system).toContain("Lucas Bywater");
    expect(system).toContain("SickBay");
    expect(system).toContain("USS Cassini");
    expect(system).toContain("2026.1231");
    expect(system).toContain("Damaged systems: Medical Scanner.");
  });

  it("truncates ship status beyond 500 chars", () => {
    const longStatus = "X".repeat(600);
    const system = renderMessages(
      DEFAULT_SYSTEM_PROMPT,
      {...ctx, shipStatus: longStatus},
      "ping",
    )[0].content;
    expect(system).toContain("X".repeat(500));
    expect(system).not.toContain("X".repeat(501));
  });
});
