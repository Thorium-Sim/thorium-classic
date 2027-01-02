export type AIDraftStatus =
  | "GENERATING" // LLM call in flight; draft created immediately so FD sees spinner
  | "PENDING" // draft ready, awaiting FD decision
  | "APPROVED" // FD approved as-is
  | "EDITED" // FD approved with content edit
  | "DECLINED" // FD rejected; no message sent
  | "FAILED"; // provider error or timeout

export interface AIDraft {
  id: string;
  simulatorId: string;
  station: string; // destination crew station (e.g. "SickBay")
  originalSender: string; // station that sent the original message (for reply routing)
  incomingMessage: string;
  suggestedContent: string;
  status: AIDraftStatus;
  flagged: boolean; // potential injection attempt detected (sentinel in LLM response)
  createdAt: number;
  resolvedAt?: number;
}

const VALID_TRANSITIONS: Record<AIDraftStatus, AIDraftStatus[]> = {
  GENERATING: ["PENDING", "FAILED"],
  PENDING: ["APPROVED", "EDITED", "DECLINED"],
  APPROVED: [],
  EDITED: [],
  DECLINED: [],
  FAILED: [],
};

export function assertTransition(
  from: AIDraftStatus,
  to: AIDraftStatus,
): void {
  if (!VALID_TRANSITIONS[from].includes(to)) {
    throw new Error(`Invalid AIDraft transition: ${from} → ${to}`);
  }
}

export function isTerminal(status: AIDraftStatus): boolean {
  return !["GENERATING", "PENDING"].includes(status);
}
