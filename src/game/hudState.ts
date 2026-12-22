import type { ChainStatus } from "./prototypeBus";

const HTML_ESCAPE_MAP: Record<string, string> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;"
};

export function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (char) => HTML_ESCAPE_MAP[char] ?? char);
}

export function formatErrorMessage(error: unknown): string {
  if (error instanceof Error) {
    return error.message || error.name;
  }
  if (typeof error === "string") {
    return error;
  }
  if (
    error !== null &&
    typeof error === "object" &&
    "message" in error &&
    typeof (error as { message: unknown }).message === "string"
  ) {
    return (error as { message: string }).message;
  }
  return String(error);
}

export interface OverlayTransform {
  x: number;
  y: number;
  scale: number;
}

export function computeOverlayTransform(
  viewportWidth: number,
  viewportHeight: number,
  zoom: number,
  leftOffset = 18,
  bottomOffset = 26
): OverlayTransform {
  const safeZoom = Number.isFinite(zoom) && zoom > 0 ? zoom : 1;
  const halfWidth = viewportWidth * 0.5;
  const halfHeight = viewportHeight * 0.5;
  const screenX = leftOffset;
  const screenY = viewportHeight - bottomOffset;

  return {
    x: halfWidth + (screenX - halfWidth) / safeZoom,
    y: halfHeight + (screenY - halfHeight) / safeZoom,
    scale: 1 / safeZoom
  };
}

export function isTerminalChainStatus(status: ChainStatus): boolean {
  return status === "Confirmed" || status === "Failed";
}

export function trimChainActions<T extends { status: ChainStatus }>(actions: T[], maxItems: number): void {
  while (actions.length > maxItems) {
    let terminalIndex = -1;
    for (let index = actions.length - 1; index >= 0; index -= 1) {
      if (isTerminalChainStatus(actions[index].status)) {
        terminalIndex = index;
        break;
      }
    }

    if (terminalIndex !== -1) {
      actions.splice(terminalIndex, 1);
    } else {
      actions.pop();
    }
  }
}

export function computeHouseInfluence(points: number, semesterDay: number): number {
  return Number((points / (18 + semesterDay * 3)).toFixed(2));
}

export function computeChainAward(
  reward: number,
  isHouseSpecific: boolean,
  houseCount: number
): { perHouse: number; totalAwarded: number } {
  if (isHouseSpecific) {
    return { perHouse: reward, totalAwarded: reward };
  }
  const perHouse = Math.max(1, Math.floor(reward / houseCount));
  return {
    perHouse,
    totalAwarded: perHouse * houseCount
  };
}
