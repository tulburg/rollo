/** Where things are on the timeline. A scene is as wide as it is long, but never too small for the pointer, so a very short one gets more room than its seconds. */
import type { Slot } from "../engine/timeline.ts";

/** The narrowest a scene is drawn, with the gap to its neighbour. */
export const NARROW = 142, CLOSEST = 260;
export type Map = { x: number[]; w: number[]; end: number; at: (t: number) => number; time: (px: number) => number };
/** What a scene has to itself: from the middle of the cut before it to the middle of the cut after it. */
export const spans = (slots: Slot[]): [number, number][] => slots.map((s, i) => [s.start + (i ? slots[i - 1].overlap / 2 : 0), s.end - s.overlap / 2]);
/** The scale at which the shortest scene is just wide enough, unless that would make the others enormous. */
export const widest = (slots: Slot[]) => { const l = spans(slots).map(([a, b]) => b - a).filter((d) => d > 0); return l.length ? Math.min(120, NARROW / Math.min(...l)) : 76; };
export function mapOf(slots: Slot[], pps: number): Map {
  const s = spans(slots), w = s.map(([a, b]) => Math.max(NARROW, (b - a) * pps)), x: number[] = []; let end = 0; for (const v of w) { x.push(end); end += v; }
  const find = (f: (i: number) => boolean) => { let i = 0; while (i < s.length - 1 && !f(i)) i++; return i; };
  return { x, w, end,
    at: (t) => { if (!s.length) return t * pps; const i = find((k) => t < s[k][1]), [a, b] = s[i]; return x[i] + ((t - a) / Math.max(0.001, b - a)) * w[i]; },
    time: (px) => { if (!s.length) return px / pps; const i = find((k) => px < x[k] + w[k]), [a, b] = s[i]; return a + ((px - x[i]) / w[i]) * (b - a); } };
}
