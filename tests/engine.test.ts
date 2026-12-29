import { describe, expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { createElement } from "react";
import { FilmFrame } from "../engine/Film.tsx";
import { nameOf, TRANSITIONS } from "../engine/registry.ts";
import { cues, renderSound } from "../engine/sound.ts";
import { BOOK, chordAt, dropScene, shape, SONGS } from "../engine/songs.ts";
import { active, layout } from "../engine/timeline.ts";
import { accept, exact } from "../server/director.ts";
import type { Film, Scene } from "../shared/types.ts";

let n = 0; const scene = (o: Partial<Scene> = {}, d = 3): Scene => ({ id: "s" + ++n, type: "own", duration: d, tone: "light", props: { title: "One", html: "<b>{{a}}</b>", css: "", made: d, "w:a": "Hi", cues: [{ t: 0.5, kind: "click" }, { t: 1, kind: "pop" }] }, out: { type: "flow", duration: 0.5 }, ...o });
const film = (o: Partial<Film> = {}): Film => ({ id: "f1", name: "Test", format: "16:9", assets: [{ id: "a", name: "a", file: "a.png", kind: "image", w: 1600, h: 1000 }], updatedAt: 0, rev: 1, scenes: [scene(), scene({ tone: "dark" }), scene()], theme: { accent: "#3457f0", font: "inter", backdrop: "studio", grain: true }, sound: { music: "pulse", musicVolume: 0.7, effects: true, effectsVolume: 0.8 }, ...o });
const draw = (f: Film, t: number, keep?: Set<string>) => renderToStaticMarkup(createElement(FilmFrame, { film: f, t, url: (a) => a.file, keep }));

describe("timeline", () => {
  test("transitions overlap, and never by more than 45% of a scene", () => { const { slots, total } = layout(film({ scenes: [scene({ out: { type: "push", duration: 5 } }, 2), scene({}, 2)] })); expect(slots[0].overlap).toBeCloseTo(0.9); expect(total).toBeCloseTo(3.1); });
  test("exactly one or two scenes are on screen at any time", () => { const { slots, total } = layout(film()); for (let t = 0; t < total; t += 0.03) { const r = active(slots, t); expect(r.a).toBeDefined(); expect(r.k).toBeWithin(0, 1.0001); if (r.b) expect(r.b.i).toBe(r.a!.i + 1); } });
  test("a film without scenes is empty, not broken", () => { const f = film({ scenes: [] }); expect(layout(f).total).toBe(0); expect(draw(f, 0)).toBe(""); expect(cues(f)).toEqual([]); });
});
describe("every transition", () => { for (const t of TRANSITIONS) for (const tone of ["light", "dark"] as const) test(`${t.name} into ${tone} draws from start to end`, () => { const f = film({ scenes: [scene({ out: { type: t.type, duration: 0.8, dir: "left" } }), scene({ tone })] }), s = layout(f).slots[0]; for (const k of [0.001, 0.25, 0.5, 0.75, 0.999]) expect(draw(f, s.end - s.overlap * (1 - k) - (s.overlap ? 0 : 0.01))).not.toMatch(/NaN|undefined|Infinity/); }); });
test("a frame is the same every time it is drawn", () => { const f = film(); expect(draw(f, 3.3)).toBe(draw(f, 3.3)); });
test("scenes kept ready are out of sight", () => { const f = film(), h = draw(f, 0.5, new Set(f.scenes.map((s) => s.id))); expect(h.match(/data-own/g)).toHaveLength(3); expect(h.match(/visibility:hidden/g)).toHaveLength(2); expect(draw(f, 0.5).match(/data-own/g)).toHaveLength(1); });
test("a scene from an early film keeps its place and its words", () => { const s = scene({ type: "show", props: { headline: "See it *work*" } }), f = film({ scenes: [s] }); expect(draw(f, 1)).toContain("See it work"); expect(nameOf(s)).toBe("Not designed yet"); expect(accept(f, { scenes: [{ id: s.id }] })).toEqual([s]); });
describe("sound", () => { test("cues sit inside the film, in order", () => { const f = film(), c = cues(f), { total } = layout(f); expect(c.length).toBeGreaterThan(5); expect(c.every((q, i) => q.t >= 0 && q.t < total && (!i || q.t >= c[i - 1].t))).toBe(true); });
  test("is as long as the film, audible and never clips", () => { const f = film(), { L } = renderSound(f), { total } = layout(f); expect(L.length / 44100).toBeCloseTo(total, 2); let m = 0, bad = 0; for (const v of L) { m = Math.max(m, Math.abs(v)); if (!Number.isFinite(v)) bad++; } expect(bad).toBe(0); expect(m).toBeGreaterThan(0.15); expect(m).toBeLessThan(1); }); });
describe("music", () => {
  const long = (music: any, n = 12, d = 3.3) => { const f = film({ scenes: Array.from({ length: n }, (_, i) => scene({ out: { type: "cut", duration: 0 } }, d + (i % 3) * 0.41)) }); f.sound = { ...f.sound, music, effects: false }; return f; };
  test("every tune leans on its chords: the first and third beat of each bar are notes of the chord", () => { for (const id of SONGS) { const S = BOOK[id], at = new Set<number>(); for (const [st, deg] of S.tune) { expect(st).toBeLessThan(64); if (st % 8) continue; at.add(Math.floor(st / 16)); const c = S.a[Math.floor(st / 16)], up = (((deg - c) % 7) + 7) % 7; expect(`${id} ${st} ${[0, 2, 4, 6].includes(up)}`).toBe(`${id} ${st} true`); } expect(at.size).toBe(4); } });
  test("the drop lands exactly on its scene, and the beat bends only a little", () => { for (const id of SONGS) for (const n of [8, 12, 20]) { const f = long(id, n); f.sound.drop = f.scenes[Math.floor(n * 0.6)].id; const s = shape(f)!, { slots } = layout(f), at = slots.find((x) => x.scene.id === f.sound.drop)!.start; expect(s.peak).toBeGreaterThan(0); expect(s.from + s.peak * s.bar).toBeCloseTo(at, 3); expect(Math.abs(s.bpm / BOOK[id].bpm - 1)).toBeLessThan(0.09); expect(s.bars.length).toBe(s.end + 1); expect(s.bars[s.peak].kind).toBe("drop"); expect(s.from + (s.end + 0.4) * s.bar).toBeLessThan(layout(f).total); } });
  test("a drop can be chosen, left to Rollo, or turned off", () => { const f = long("rush"); expect(dropScene(f)).toBeDefined(); f.sound.drop = "none"; expect(shape(f)!.peak).toBe(-1); f.sound.drop = f.scenes[5].id; expect(dropScene(f)).toBe(f.scenes[5].id); });
  test("fills the range from bass to air, is louder at the drop than at the start, and never clips", () => { for (const id of ["pulse", "grand"]) { const f = long(id, 7, 2.4), { L } = renderSound(f), s = shape(f)!, rms = (b: number) => { let e = 0; const a = Math.round(b * s.bar * 44100), z = Math.round((b + 1) * s.bar * 44100); for (let i = a; i < z; i++) e += L[i] ** 2; return Math.sqrt(e / (z - a)); }; expect(rms(s.peak)).toBeGreaterThan(rms(0) * 1.4); let m = 0; for (const v of L) { if (!Number.isFinite(v)) throw new Error("not a number"); m = Math.max(m, Math.abs(v)); } expect(m).toBeLessThan(0.95); expect(m).toBeGreaterThan(0.5); expect(chordAt(s, 0)).toBeNumber(); } }, 20_000);
  test("the same film always sounds the same", () => { const f = long("night", 6), a = renderSound(f).L, b = renderSound(f).L; expect(Bun.hash(a.buffer as ArrayBuffer)).toBe(Bun.hash(b.buffer as ArrayBuffer)); });
});
describe("Claude's answers are checked", () => {
  test("values out of range are pulled in and ready-made types are not taken", () => { const r = accept(film(), { scenes: [{ type: "show", props: { headline: "x" } }, { duration: 99, tone: "pink", out: { type: "teleport", duration: 9 }, code: { html: "<b></b>", css: "" } }] }); expect(r).toHaveLength(1); expect(r[0]).toMatchObject({ type: "own", duration: 12, tone: "light", out: { type: "flow" } }); });
  test("an empty answer is refused", () => expect(() => accept(film(), { scenes: [] })).toThrow());
  test("a link that is not in the project is replaced with the real one", () => { const f = film({ scenes: [scene({ props: { "w:link": "github.com/sldashu/x" } })] }); expect(exact(f, { url: "github.com/me/x", readme: "" }).scenes[0].props["w:link"]).toBe("github.com/me/x"); });
});
