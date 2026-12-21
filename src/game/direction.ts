// Pure camera and performance math. Never consume the academy's simulation RNG.
type Activity = "moving" | "idle" | "working";
interface Point { x: number; y: number }
export function choose(mode: string, elapsed: number, ids: readonly string[]): string {
  if (mode === "tour" && ids.length) return ids[Math.floor(Math.max(0, elapsed) / 8000) % ids.length];
  return ids.includes(mode) ? mode : "";
}

export function frame(x: number, y: number, dx: number, dy: number, state: Activity, still: boolean) {
  if (still) return { x, y, zoom: 2 };
  const travel = state === "moving";
  const lead = travel ? Math.min(0.44, 136 / Math.max(1, Math.abs(dx), Math.abs(dy) * 1.8)) : 0;
  return { x: x + dx * lead, y: y + dy * lead, zoom: travel ? 1.8 : state === "working" ? 2.7 : 2.2 };
}

export function settle(dt: number, still: boolean): number {
  return still ? 1 : 1 - Math.exp(-Math.max(0, dt) / 155);
}

export function face(state: Activity, ms: number, dx: number, dy: number, still: boolean) {
  const look = state === "moving";
  const atWork = state === "working";
  const blink = !still && ms % 3610 < 108;
  const attention = still ? 0 : Math.sin(ms / (atWork ? 132 : 780));
  return {
    x: look ? Math.sign(dx) * 1.6 : attention * 0.85,
    y: look ? Math.sign(dy) * 1.45 : atWork ? 1.2 : -0.25,
    eye: blink ? 0.45 : atWork ? 1.25 : 1.95,
    smile: state === "idle" ? 1.35 : 0
  };
}

// Keep the first active target even after the scene shifts it out of its queue.
export function corners(points: readonly Point[]): Point[] {
  return points.filter((p, i) => {
    if (i === 0 || i === points.length - 1) return true;
    const a = points[i - 1], b = points[i + 1];
    return Math.sign(p.x - a.x) !== Math.sign(b.x - p.x) || Math.sign(p.y - a.y) !== Math.sign(b.y - p.y);
  });
}

// Deliberately independent of the renderer's callback cadence. A short hold
// at a corner is preferable to turning early into a later simulation tick.
export function travelPosition(x: number, y: number, next: Point | undefined, start: number, end: number, now: number): Point {
  if (!next || end <= start) return { x, y };
  const t = Math.min(1, Math.max(0, (now - start) / (end - start)));
  return { x:x+(next.x-x)*t, y:y+(next.y-y)*t };
}
