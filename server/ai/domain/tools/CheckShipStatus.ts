// AppStateView is a read-only projection of App — keeps the domain independent of Thorium internals.
export interface AppStateView {
  simulators: Array<{id: string; name: string; [key: string]: any}>;
  systems: Array<{
    simulatorId: string;
    name: string;
    damage?: {damaged: boolean};
  }>;
  crew: Array<{
    simulatorId: string;
    name: string;
    position: string;
    [key: string]: any;
  }>;
}

export function checkShipStatus(
  simulatorId: string,
  state: AppStateView,
): string {
  const damaged = state.systems.filter(
    s => s.simulatorId === simulatorId && s.damage?.damaged,
  );
  if (!damaged.length) return "All ship systems nominal.";
  return `Damaged systems: ${damaged.map(s => s.name).join(", ")}.`;
}
