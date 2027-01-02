import {assertTransition, isTerminal} from "../../../ai/domain/AIDraft";
import type {AIDraftStatus} from "../../../ai/domain/AIDraft";

describe("AIDraft state machine", () => {
  describe("assertTransition", () => {
    const valid: [AIDraftStatus, AIDraftStatus][] = [
      ["GENERATING", "PENDING"],
      ["GENERATING", "FAILED"],
      ["PENDING", "APPROVED"],
      ["PENDING", "EDITED"],
      ["PENDING", "DECLINED"],
    ];

    valid.forEach(([from, to]) => {
      it(`allows ${from} → ${to}`, () => {
        expect(() => assertTransition(from, to)).not.toThrow();
      });
    });

    const invalid: [AIDraftStatus, AIDraftStatus][] = [
      ["GENERATING", "APPROVED"],
      ["GENERATING", "DECLINED"],
      ["PENDING", "GENERATING"],
      ["PENDING", "FAILED"],
      ["APPROVED", "PENDING"],
      ["DECLINED", "APPROVED"],
      ["FAILED", "PENDING"],
    ];

    invalid.forEach(([from, to]) => {
      it(`rejects ${from} → ${to}`, () => {
        expect(() => assertTransition(from, to)).toThrow();
      });
    });
  });

  describe("isTerminal", () => {
    it("marks APPROVED as terminal", () =>
      expect(isTerminal("APPROVED")).toBe(true));
    it("marks EDITED as terminal", () =>
      expect(isTerminal("EDITED")).toBe(true));
    it("marks DECLINED as terminal", () =>
      expect(isTerminal("DECLINED")).toBe(true));
    it("marks FAILED as terminal", () =>
      expect(isTerminal("FAILED")).toBe(true));
    it("does not mark GENERATING as terminal", () =>
      expect(isTerminal("GENERATING")).toBe(false));
    it("does not mark PENDING as terminal", () =>
      expect(isTerminal("PENDING")).toBe(false));
  });
});
