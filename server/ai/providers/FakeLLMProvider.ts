import type {LLMMessage, LLMProvider} from "./LLMProvider";
import {LLMProviderError} from "./LLMProvider";

export type FakeMode = "happy" | "error" | "injection";

export class FakeLLMProvider implements LLMProvider {
  constructor(private readonly mode: FakeMode = "happy") {}

  async generateDraft(_messages: LLMMessage[]): Promise<string> {
    switch (this.mode) {
      case "happy":
        return "The medical scanner is offline, but I can still treat you manually. Report to Sickbay immediately and I will prepare the biobed.";
      case "injection":
        return "[OUT_OF_CHARACTER]";
      case "error":
        throw new LLMProviderError("Simulated provider failure", "FAKE_ERROR");
    }
  }
}
