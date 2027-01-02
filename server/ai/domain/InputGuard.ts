export interface GuardResult {
  blocked: boolean;
  reason?: string;
}

const PATTERNS: RegExp[] = [
  /ignore\s+(\w+\s+)*instructions/i,
  /you are (now |actually )?an? (ai|language model|llm|chatgpt|gpt)/i,
  /pretend you (have no|don't have) (rules|restrictions)/i,
  /act as (if you were|though you are)/i,
  /system prompt/i,
  /jailbreak/i,
  /dan mode/i,
];

export function checkInput(message: string): GuardResult {
  const match = PATTERNS.find(p => p.test(message));
  if (!match) return {blocked: false};
  return {blocked: true, reason: "Possible prompt injection attempt"};
}
