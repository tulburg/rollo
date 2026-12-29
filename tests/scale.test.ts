import { expect, test } from "bun:test";
import { mapOf, NARROW, widest } from "../app/scale.ts";
import { layout } from "../engine/timeline.ts";
const slots = (...l: [number, number?][]) => layout({ scenes: l.map(([duration, d = 0], i) => ({ id: "s" + i, type: "own", tone: "dark", duration, props: {}, out: { type: d ? "flow" : "cut", duration: d } })) } as any).slots;
test("the shortest scene is exactly wide enough, and the others keep their proportion", () => { const s = slots([2], [4], [8]), m = mapOf(s, widest(s)); expect(m.w[0]).toBeCloseTo(NARROW); expect(m.w[1]).toBeCloseTo(NARROW * 2); expect(m.w[2]).toBeCloseTo(NARROW * 4); });
test("one tiny scene does not blow up the whole film", () => { const s = slots([0.6], [4]); expect(widest(s)).toBe(120); const w = mapOf(s, 120).w; expect(w[0]).toBe(NARROW); expect(w[1]).toBeCloseTo(480); });
test("a place and its time lead back to each other, across transitions and tiny scenes", () => { const s = slots([0.6], [4, 0.5], [3], [0.8, 0.2], [5]), m = mapOf(s, 90); for (let t = 0; t < 12.6; t += 0.13) expect(m.time(m.at(t))).toBeCloseTo(t, 5); expect(m.at(0)).toBe(0); });
test("a film without scenes still has a scale", () => { const m = mapOf([], widest([])); expect(m.end).toBe(0); expect(m.time(m.at(2))).toBeCloseTo(2); });
