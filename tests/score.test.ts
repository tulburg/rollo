import { expect, test } from "bun:test";
import { scoreOf } from "../engine/score.ts";
import { shape, SONGS } from "../engine/songs.ts";

const film = (music: string, id = "f1"): any => ({ id, format: "16:9", sound: { music }, assets: [], scenes: Array.from({ length: 14 }, (_, i) => ({ id: "s" + i, type: "own", duration: 4, tone: "dark", props: {}, out: { type: "cut", duration: 0 } })) });
/** Reads a bar back: each note's length, and its pitch with the key applied. */
const SHARPS: Record<string, number> = { C: 0, G: 1, D: 2, A: 3, E: 4, B: 5, "F#": 6, F: -1, Bb: -2, Eb: -3, Ab: -4, Db: -5 }, PC: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const major = (key: string) => { const [n, k] = key.split(" "); if (k === "major") return n; const pc = (PC[n[0]] + (n[1] === "#" ? 1 : n[1] === "b" ? -1 : 0) + 3 + 12) % 12; return Object.keys(SHARPS).find((x) => (PC[x[0]] + (x[1] === "#" ? 1 : x[1] === "b" ? -1 : 0) + 12) % 12 === pc)!; };
const signs = (key: string) => { const n = SHARPS[major(key)], m: Record<string, number> = {}; for (const c of n > 0 ? "FCGDAEB".slice(0, n) : "BEADGCF".slice(0, -n)) m[c] = Math.sign(n); return m; };
for (const id of SONGS) for (const f of ["f1", "f2", "f3", "f4", "f5", "f6"]) test(`${id} is written out right (${f})`, () => {
  const x = film(id, f), r = scoreOf(x)!, s = shape(x)!, own = signs(r.key), bars = r.abc.split("\n").slice(5).join(" ").split("|").map((b) => b.trim()).filter(Boolean), scale = new Set<number>();
  expect(bars.length).toBe(r.bars); expect(r.drop).toBeCloseTo(s.peak > 0 ? s.from + s.peak * s.bar : 0);
  for (const b of bars) { let len = 0; for (const [, mark, n, , l] of b.replace(/"[^"]*"/, "").matchAll(/([_^=]?)([A-Ga-gz])([,']*)(\d+)/g)) { len += Number(l); if (n !== "z") scale.add((PC[n.toUpperCase()] + (mark ? { _: -1, "^": 1, "=": 0 }[mark]! : own[n.toUpperCase()] ?? 0) + 12) % 12); } expect(len).toBe(16); }
  // Every song keeps to one scale of seven notes. A wrongly spelled note would be an eighth.
  expect(scale.size).toBeLessThanOrEqual(7);
});
