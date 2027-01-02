// Flat context type: no Thorium coupling. The adapter maps App state to this.
export interface PromptContext {
  crewName: string;
  crewRole: string;
  shipName: string;
  stardate: string;
  shipStatus: string; // injected from checkShipStatus(); max 500 chars enforced in renderer
}
