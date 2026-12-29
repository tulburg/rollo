/** The soundtrack, played from the film itself. The preview and the export run this same code. */
import type { Film } from "../shared/types.ts";
import { ctxFor } from "./Film.tsx";
import { defOf } from "./registry.ts";
import { effect, type Cue } from "./effects.ts";
import { bus, harmony, music, MUSIC, shape, type Bus, type Desk } from "./songs.ts";
import { dice, Filter, SR } from "./synth.ts";
import { layout } from "./timeline.ts";
export { bpmOf, dropScene, MUSIC, tempoOf } from "./songs.ts"; export { SR };

/** Typing and counting sound like it by themselves, unless the scene already says what they sound like. */
function hands(html: string, own: Cue[], k: number): Cue[] {
  const res: Cue[] = [], quiet = (a: number, b: number) => !own.some((q) => ["key", "tick"].includes(q.kind) && q.t >= a - 0.1 && q.t <= b + 0.1);
  for (const [, x] of html.matchAll(/data-type="([^"]+)"/g)) { const [a, len = 1] = x.trim().split(/\s+/).map(Number).map((v) => v * k); if (!Number.isFinite(a + len) || !quiet(a, a + len)) continue; for (let t = a, i = 0; t < a + len && i < 70; i++, t += 0.052 + dice(i * 3.7 + a) * 0.05) res.push({ t, kind: "key", gain: 0.42 }); }
  for (const [, x] of html.matchAll(/data-count="([^"]+)"/g)) { const [, , a, len = 1] = x.trim().split(/\s+/).map(Number).map((v, i) => (i > 1 ? v * k : v)); if (!Number.isFinite(a + len) || !quiet(a, a + len)) continue; const n = Math.min(14, Math.round(len * 12)); for (let i = 0; i < n; i++) res.push({ t: a + len * (1 - (1 - i / n) ** 1.8), kind: "tick", gain: 0.3 }); }
  return res;
}
/** Every sound the picture asks for, in film time. */
export function cues(film: Film): (Cue & { scene: number })[] {
  const { slots, total } = layout(film), res: (Cue & { scene: number })[] = [];
  for (const s of slots) {
    const c = ctxFor(film, s.scene, 0, () => "", {}, s.overlap), own = defOf(s.scene).cues(s.scene.props, c.d, c), made = s.scene.props.made || s.scene.duration;
    for (const q of [...own, ...hands(String(s.scene.props.html ?? ""), own, s.scene.duration / made)]) if (q.t >= 0 && q.t < s.scene.duration - s.overlap * 0.6) res.push({ ...q, t: s.start + q.t, scene: s.i });
    if (s.overlap) {
      const at = s.end - s.overlap, ty = s.scene.out.type;
      if (ty === "push" || ty === "zoom" || ty === "drop" || ty === "iris" || ty === "sweep") res.push({ t: at, kind: "whoosh", gain: 0.62, len: Math.max(0.45, s.overlap * 1.25), scene: s.i });
      if (ty === "slats" || ty === "mosaic") for (let i = 0; i < 9; i++) res.push({ t: at + (i / 9) * s.overlap * 0.75, kind: "tick", gain: 0.5, pan: i / 4.5 - 1, scene: s.i });
      if (ty === "drop") res.push({ t: at + s.overlap * 0.85, kind: "thud", gain: 0.6, scene: s.i });
    }
  }
  return res.filter((q) => q.t < total).sort((a, b) => a.t - b.t);
}

/** Two rooms in one: early walls close by, and a long soft tail that keeps moving so it never rings. */
function room(send: Bus, L: Float32Array, R: Float32Array, size: number) {
  const n = send.L.length, ds = [1637, 1949, 2267, 2609, 2971, 3373, 3677, 4051].map((d) => Math.round(d * (0.62 + 0.5 * size))), bufs = ds.map((d) => new Float32Array(d)), at = new Int32Array(8), damp = new Float32Array(8), y = new Float32Array(8), fb = 0.76 + 0.13 * size, pre = Math.round(SR * 0.016), low = new Filter(190, 0.7), low2 = new Filter(190, 0.7);
  for (let i = 0; i < n; i++) {
    const j = i - pre; let a = j >= 0 ? send.L[j] : 0, b = j >= 0 ? send.R[j] : 0; low.run(a); low2.run(b); a = low.high; b = low2.high;
    let sum = 0; for (let k = 0; k < 8; k++) { const o = bufs[k][at[k]]; damp[k] += (o - damp[k]) * 0.52; y[k] = damp[k]; sum += damp[k]; } sum *= 0.25;
    for (let k = 0; k < 8; k++) { bufs[k][at[k]] = (k & 1 ? b : a) * 0.42 + (y[k] - sum) * fb; if (++at[k] === ds[k]) at[k] = 0; }
    L[i] += (y[0] - y[2] + y[4] - y[6]) * 0.62; R[i] += (y[1] - y[3] + y[5] - y[7]) * 0.62;
  }
}
/** Repeats that jump from ear to ear, a little darker each time. */
function echoes(send: Bus, L: Float32Array, R: Float32Array, time: number, back: Bus) {
  const n = send.L.length, d = Math.max(1, Math.round(time * SR)), a = new Float32Array(d), b = new Float32Array(d), f = new Filter(3400, 0.6), g = new Filter(3400, 0.6), h = new Filter(260, 0.6), h2 = new Filter(260, 0.6);
  for (let i = 0, k = 0; i < n; i++) { const x = a[k], y = b[k]; f.run(x); g.run(y); h.run(f.low); h2.run(g.low); a[k] = (send.L[i] + send.R[i]) * 0.5 + h2.high * 0.46; b[k] = h.high * 0.92; if (++k === d) k = 0; L[i] += x * 0.7 + y * 0.12; R[i] += y * 0.7 + x * 0.12; back.L[i] += x * 0.12; back.R[i] += y * 0.12; }
}
/** Gives a part its place: nothing below `cut`, less mud around `mud`, more edge around `edge`. */
function tone3(b: Bus, cut: number, mud: number, mudDb: number, edge: number, edgeDb: number) {
  const m = 10 ** (mudDb / 20) - 1, e = 10 ** (edgeDb / 20) - 1; for (const x of [b.L, b.R]) { const a = new Filter(cut, 0.7), f = new Filter(mud, 0.9), g = new Filter(edge, 0.55); for (let i = 0; i < x.length; i++) { a.run(x[i]); const y = a.high; f.run(y); g.run(y); x[i] = y + f.band * m / 0.9 + g.band * e / 0.55; } }
}
/** The last stage: rumble out, a little air in, the parts held together, and loud enough for a feed without ever clipping. The gain is fixed, so the volume sliders still mean what they say. */
function master(b: Bus) {
  const n = b.L.length, one = (x: Float32Array) => { const cut = new Filter(27, 0.75), warm = new Filter(105, 0.7), air = new Filter(8200, 0.6); for (let i = 0; i < n; i++) { cut.run(x[i]); const y = cut.high; warm.run(y); air.run(y); x[i] = y + warm.low * LOWS + air.high * AIR; } }; one(b.L); one(b.R);
  // Below 130 Hz both ears get the same, as every club, phone and laptop wants it.
  const lo = new Filter(130, 0.6); let glue = 0; for (let i = 0; i < n; i++) { const m = (b.L[i] + b.R[i]) / 2, s = (b.L[i] - b.R[i]) / 2; lo.run(s); const w = lo.high * 1.12, e = m * m + w * w; glue += (e - glue) * (e > glue ? 0.0016 : 0.00016); const c = glue > 0.05 ? (0.05 / glue) ** 0.17 : 1; b.L[i] = (m + w) * c * GAIN; b.R[i] = (m - w) * c * GAIN; }
  const soft = (x: number) => { const a = Math.abs(x); return a < 0.6 ? x : Math.sign(x) * (0.6 + 0.62 * Math.tanh((a - 0.6) / 0.62)); }, TOP = 0.74, look = Math.round(SR * 0.004), back = Math.exp(-1 / (SR * 0.085)), need = new Float32Array(n); let g = 1;
  for (let i = 0; i < n; i++) { b.L[i] = soft(b.L[i]); b.R[i] = soft(b.R[i]); const p = Math.max(Math.abs(b.L[i]), Math.abs(b.R[i])); need[i] = p > TOP ? TOP / p : 1; }
  const q = new Int32Array(n); let h = 0, e = 0;
  for (let i = 0, j = 0; i < n; i++) { for (; j < n && j <= i + look; j++) { while (e > h && need[q[e - 1]] >= need[j]) e--; q[e++] = j; } while (q[h] < i) h++; const want = need[q[h]]; g = want < g ? g + (want - g) * 0.03 : want - (want - g) * back; const s = Math.min(g, need[i]); b.L[i] *= s; b.R[i] *= s; }
}
const GAIN = 1.02, LOWS = 0.1, AIR = 0.4;

export function renderSound(film: Film, file?: { L: Float32Array; R: Float32Array }, only?: (keyof Desk)[]): { L: Float32Array; R: Float32Array } {
  const { total } = layout(film), n = Math.max(1, Math.ceil(total * SR)), d: Desk = { drums: bus(n), low: bus(n), band: bus(n), top: bus(n), fx: bus(n), room: bus(n), echo: bus(n) }, out = bus(n), s = film.sound, sh = shape(film);
  if (s.music === "file" && file) for (let i = 0; i < n && i < file.L.length; i++) { d.band.L[i] = file.L[i] * s.musicVolume * 0.62; d.band.R[i] = file.R[i] * s.musicVolume * 0.62; }
  else if (sh && s.musicVolume > 0) music(d, film, sh, s.musicVolume);
  if (s.effects) {
    const tone = harmony(film), last = new Map<string, { t: number; n: number }>(), dips: [number, number][] = [];
    for (const q of cues(film)) { const w = last.get(q.kind), run = w && q.t - w.t < 0.34 ? w.n + 1 : 0; last.set(q.kind, { t: q.t, n: run }); effect(d, q, s.effectsVolume, tone(q.t), run); if (q.kind === "impact" || q.kind === "sub") dips.push([q.t, 0.35 * (q.gain ?? 0.7)]); }
    // The biggest hits push the music down for a moment.
    for (const [t, k] of dips) { const a = Math.round(t * SR), m = Math.round(0.5 * SR); for (let i = 0; i < m && a + i < n; i++) { const g = 1 - k * Math.min(1, i / 300) * (1 - i / m); for (const x of [d.band, d.low, d.top]) { x.L[a + i] *= g; x.R[a + i] *= g; } } }
  }
  if (sh) { tone3(d.band, 150, 340, -3.2, 2900, 4.2); tone3(d.top, 210, 420, -2, 3300, 3.6); tone3(d.drums, 28, 300, -2, 4200, 2); }
  const on = (k: keyof Desk) => !only || only.includes(k); for (const k of ["drums", "low", "band", "top", "fx"] as const) if (on(k)) for (let i = 0; i < n; i++) { out.L[i] += d[k].L[i]; out.R[i] += d[k].R[i]; }
  if (on("echo")) echoes(d.echo, out.L, out.R, sh ? sh.beat * 0.75 : 0.36, d.room); if (on("room")) room(d.room, out.L, out.R, s.music === "grand" ? 1 : 0.6);
  master(out); const fade = Math.min(0.7, total / 4) * SR; for (let i = 0; i < n; i++) { const g = Math.min(1, (n - i) / fade) * Math.min(1, i / 120); out.L[i] *= g; out.R[i] *= g; }
  return out;
}
export function wav({ L, R }: { L: Float32Array; R: Float32Array }): ArrayBuffer {
  const n = L.length, buf = new ArrayBuffer(44 + n * 4), v = new DataView(buf), w = (o: number, s: string) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
  w(0, "RIFF"); v.setUint32(4, 36 + n * 4, true); w(8, "WAVEfmt "); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 2, true); v.setUint32(24, SR, true); v.setUint32(28, SR * 4, true); v.setUint16(32, 4, true); v.setUint16(34, 16, true); w(36, "data"); v.setUint32(40, n * 4, true);
  const o = new Int16Array(buf, 44); for (let i = 0; i < n; i++) { o[i * 2] = Math.max(-1, Math.min(1, L[i])) * 32700; o[i * 2 + 1] = Math.max(-1, Math.min(1, R[i])) * 32700; }
  return buf;
}
