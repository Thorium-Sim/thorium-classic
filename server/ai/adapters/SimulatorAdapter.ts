import type {PromptContext} from "../domain/PromptContext";
import type {AppStateView} from "../domain/tools/CheckShipStatus";
import {checkShipStatus} from "../domain/tools/CheckShipStatus";
import {DEFAULT_SYSTEM_PROMPT} from "../domain/PromptRenderer";

export interface AIStationConfig {
  enabled: boolean;
  systemPrompt: string;
  takenOver: boolean;
  autonomousMode: boolean;
  fallbackResponses: string[];
}

type AppState = AppStateView;

export function getAIConfig(
  simulatorId: string,
  station: string,
  appState: AppState,
): AIStationConfig | null {
  const sim = appState.simulators.find(s => s.id === simulatorId);
  if (!sim) return null;
  return sim.aiStations?.[station] ?? null;
}

export function buildPromptContext(
  simulatorId: string,
  station: string,
  appState: AppState,
): PromptContext {
  const sim = appState.simulators.find(s => s.id === simulatorId);
  const shipName = sim?.name ?? "Unknown Ship";

  const crewMember = appState.crew.find(
    c => c.simulatorId === simulatorId && c.position === station,
  );
  const crewName = (crewMember as any)?.fullName ?? (crewMember as any)?.name ?? station;
  const crewRole = (crewMember as any)?.jobTitle ?? crewMember?.position ?? station;

  const now = new Date();
  const stardate = `${now.getFullYear()}.${String(now.getMonth() + 1).padStart(2, "0")}${String(now.getDate()).padStart(2, "0")}`;

  const shipStatus = checkShipStatus(simulatorId, appState);

  return {crewName, crewRole, shipName, stardate, shipStatus};
}

export function getSystemPrompt(config: AIStationConfig): string {
  return config.systemPrompt || DEFAULT_SYSTEM_PROMPT;
}
