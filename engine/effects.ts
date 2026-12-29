/** The sounds things make. Each is built in layers (the touch, the body, the air) and those with a pitch take it from the music that is playing. */
import * as I from "./synth.ts";
import { dice, type Snd } from "./synth.ts";
import type { Cue } from "./own.tsx";
import { once, put, type Desk } from "./songs.ts";

export type { Cue } from "./own.tsx";

const n = I.noise, TAU = Math.PI * 2, tap = (len: number, dec: number, seed: number) => I.wide(len, (t, i, s) => n[(i + seed * 997 + (s > 0 ? 3000 : 0)) % n.length] * Math.exp(-t * dec));
/** Moves a sound from one side to the other as it goes by. */
const pass = (s: Snd, dir: number): Snd => { const k = s.L.length, L = new Float32Array(k), R = new Float32Array(k); for (let i = 0; i < k; i++) { const p = dir * (-0.75 + 1.5 * (i / k)); L[i] = s.L[i] * Math.min(1, 1 - p); R[i] = s.R[i] * Math.min(1, 1 + p); } return { L, R }; };
/** Something smooth going by: a soft, rounded breath of air that opens and closes, and a quiet hum in the song's key that bends as it passes. No hiss: nothing is left of the noise but the narrow band the ear reads as movement. */
const glide = (len: number, seed: number, notes: number[], deep = 1): Snd => {
  const hump = (k: number, at: number, w: number) => Math.exp(-(((k - at) / w) ** 2)), src = I.wide(len, (_, i, s) => n[(i + seed * 5231 + (s > 0 ? 30000 : 0)) % n.length]), way = (t: number) => 210 + 760 * hump(t / len, 0.52, 0.24);
  // Twice through the same narrow band, so the sides fall away steeply.
  const air = I.filter(I.filter(I.filter(src, "band", way, 2.4), "band", (t) => way(t) * 1.12, 2), "low", 2400, 0.6), edge = I.filter(I.filter(src, "band", (t) => 900 + 1900 * hump(t / len, 0.52, 0.2), 1.8), "band", (t) => 1000 + 1700 * hump(t / len, 0.52, 0.2), 1.5);
  const hum = I.wide(len, (t, _, s) => { const k = t / len, bend = 0.045 * len * Math.log(Math.cosh((k - 0.52) * 7)) / 7; return notes.reduce((a, m, j) => { const f = I.hz(m) * (1 + s * 0.0018), p = TAU * f * (t * 1.0 - bend); return a + (Math.sin(p) + 0.22 * Math.sin(2 * p) * hump(k, 0.52, 0.16)) / (1 + j * 0.8); }, 0); });
  const r = I.make(len); for (let i = 0; i < r.L.length; i++) { const k = i / r.L.length, e = Math.min(1, i / 900, (r.L.length - i) / 1600), a = 0.95 * hump(k, 0.5, 0.2), b = 0.34 * hump(k, 0.53, 0.13), h = 0.055 * hump(k, 0.52, 0.2) * deep; r.L[i] = e * (air.L[i] * a + edge.L[i] * b + hum.L[i] * h); r.R[i] = e * (air.R[i] * a + edge.R[i] * b + hum.R[i] * h); } return r;
};

/** `run` counts how many of its kind came just before, so a row of things that pop in climbs the scale by itself. */
export function effect(d: Desk, q: Cue, g0: number, scale: number[], run = 0) {
  const v = Math.floor(dice(q.t * 13.7) * 4), g = g0 * (q.gain ?? 0.7), pan = (q.pan ?? 0) + (dice(q.t * 3.1) - 0.5) * 0.12, up = Math.max(0, Math.round(q.step ?? run)), m = (k: number) => scale[(k + up) % scale.length] + 12 * Math.min(2, Math.floor((k + up) / scale.length)), sec = (d0: number) => Math.round(Math.max(0.12, Math.min(6, q.len ?? d0)) * 50) / 50, go = (key: string, f: () => Snd, at = 0, o: { g?: number; pan?: number; room?: number; echo?: number } = {}) => put(d, d.fx, once(["fx", q.kind, key].join(), f), q.t + at, { room: 0.1, ...o, g: g * (o.g ?? 1), pan: Math.max(-1, Math.min(1, (o.pan ?? 0) + pan)) });
  switch (q.kind) {
    // A good trackpad: a low knock you feel, a crisp edge you hear, and the smaller sound of letting go.
    case "click": go("d" + v, () => I.layer([I.mono(0.09, (t) => Math.sin(TAU * (168 + v * 6) * t) * Math.exp(-t * 74) * Math.min(1, t * 4000)), 0.27], [I.filter(tap(0.03, 300, v), "band", 3100 + v * 160, 1), 1.7], [I.filter(tap(0.012, 900, v + 9), "high", 7000), 0.42]), 0, { g: 0.95 }); go("u" + v, () => I.layer([I.mono(0.05, (t) => Math.sin(TAU * 260 * t) * Math.exp(-t * 95)), 0.2], [I.filter(tap(0.02, 480, v + 4), "band", 4700, 1.2), 0.62]), 0.085, { g: 0.8, pan: 0.05 }); break;
    case "key": go("k" + v, () => I.layer([I.mono(0.08, (t) => Math.sin(TAU * (205 + v * 17) * t) * Math.exp(-t * 82)), 0.17], [I.filter(tap(0.035, 200, v + 20), "band", 1900 + v * 260, 1.2), 1.2], [I.filter(tap(0.012, 800, v + 30), "high", 6000), 0.3]), 0, { g: 0.62 + dice(q.t * 91) * 0.26, pan: (dice(q.t * 57) - 0.5) * 0.4, room: 0.05 }); break;
    case "tick": go("t" + v, () => I.layer([I.mono(0.05, (t) => Math.sin(TAU * (2350 + v * 90) * t) * Math.exp(-t * 190)), 0.42], [I.filter(tap(0.014, 700, v + 40), "high", 5200), 0.55]), 0, { g: 0.62, room: 0.07 }); break;
    case "switch": { const a = m(2), b = m(4); go("s", () => I.filter(tap(0.03, 300, 3), "band", 2700, 1.2), 0, { g: 0.8 }); go("a" + a, () => I.marimba(a, 0.3), 0.004, { g: 0.24 }); go("a" + b, () => I.marimba(b, 0.5), 0.07, { g: 0.32, room: 0.25 }); break; }
    // Two magnets finding each other.
    case "snap": go("a", () => I.layer([I.filter(tap(0.02, 420, 5), "band", 3900, 1.4), 0.9], [I.mono(0.07, (t) => Math.sin(TAU * 310 * t) * Math.exp(-t * 90)), 0.35])); go("b", () => I.layer([I.filter(tap(0.05, 190, 6), "band", 1700, 1.1), 0.95], [I.mono(0.16, (t) => Math.sin(TAU * (118 * t + 0.5 * (1 - Math.exp(-t * 80)))) * Math.exp(-t * 30)), 0.62]), 0.034, { room: 0.18 }); break;
    case "pop": { const p = m(0); go("p" + p, () => { const f = I.hz(p); return I.layer([I.mono(0.24, (t) => Math.sin(TAU * (f * t - f * 0.0105 * (1 - Math.exp(-t * 52)))) * Math.exp(-t * 21) * Math.min(1, t * 1500)), 0.62], [I.mono(0.12, (t) => Math.sin(TAU * f * 2.01 * t) * Math.exp(-t * 46)), 0.2], [I.filter(tap(0.012, 700, 8), "band", 2400, 1), 0.36]); }, 0, { g: 0.72, room: 0.24 }); break; }
    case "glass": { const p = m(2); go("g" + p, () => I.glass(p, 1.4), 0, { g: 0.5, room: 0.4, echo: 0.12 }); break; }
    case "chime": [0, 2, 4, 5].forEach((k, i) => { const p = m(k); go("b" + p, () => I.layer([I.bell(p, 2), 0.7], [I.glass(p + 12, 1.2), 0.32]), i * 0.062, { g: 0.36 * (1 - i * 0.1), pan: (i - 1.5) * 0.28, room: 0.5, echo: 0.16 }); }); break;
    // Something went right: two notes up, a chord that opens, and glitter.
    case "win": { const a = m(0), b = m(3); go("m" + a, () => I.marimba(a, 0.7), 0, { g: 0.55 }); go("m" + b, () => I.layer([I.marimba(b, 0.9), 0.8], [I.bell(b, 1.8), 0.5]), 0.11, { g: 0.62, room: 0.35 }); [m(2), m(4), m(5)].forEach((p, i) => go("g" + p, () => I.glass(p, 1.3), 0.2 + i * 0.045, { g: 0.24, pan: i * 0.5 - 0.5, room: 0.5, echo: 0.2 })); break; }
    case "sparkle": for (let i = 0; i < 11; i++) { const p = m([4, 2, 5, 3, 7, 4, 8, 6, 9, 7, 10][i]) + 12; go("s" + p, () => I.glass(p, 0.6), i * 0.042 + dice(i + q.t) * 0.02, { g: 0.13 * (0.6 + 0.6 * Math.sin((i / 10) * Math.PI)), pan: dice(i * 7 + q.t) * 1.6 - 0.8, room: 0.55, echo: 0.2 }); } break;
    case "slide": { const l = sec(0.4), p = m(0) - 12; go("l" + l + v + p, () => glide(l, v, [p], 0.7), 0, { g: 0.5 }); break; }
    case "paper": go("p" + v, () => { const l = 0.3, s = I.filter(I.wide(l, (t, i, x) => n[(i + v * 8000 + (x > 0 ? 5000 : 0)) % n.length] * (0.25 + 0.75 * Math.abs(n[((t * 90) | 0) + v * 50])) * Math.min(1, t * 60) * Math.exp(-t * 11)), "band", (t) => 2200 + 3600 * (t / l), 0.8); return I.layer([s, 1.25], [I.mono(0.1, (t) => Math.sin(TAU * 140 * t) * Math.exp(-t * 40)), 0.2]); }, 0, { g: 0.7 }); break;
    case "zip": { const a = m(0), l = sec(0.22); go("z" + a + l, () => { const f = I.hz(a - 12); return I.layer([I.mono(l, (t) => Math.sin(TAU * f * (t + (1.6 * t * t) / l)) * Math.sin((Math.PI * t) / l)), 0.4], [I.filter(I.mono(l, (t, i) => n[i] * Math.sin((Math.PI * t) / l) ** 2), "band", (t) => 1400 + 6500 * (t / l), 2), 0.7]); }, 0, { g: 0.6, room: 0.16, echo: 0.1 }); break; }
    case "whoosh": { const l = sec(0.62), dir = dice(q.t * 5.3) > 0.5 ? 1 : -1, c = [m(0) - 24, m(2) - 24, m(0) - 12]; go("w" + l + v + dir + c, () => pass(I.layer([glide(l, v, c), 1], [I.mono(l, (t) => Math.sin(TAU * (54 * t + 9 * (t / l) ** 2)) * Math.sin((Math.PI * t) / l) ** 2), 0.14]), dir), 0, { g: 0.88, room: 0.24 }); break; }
    case "rise": { const l = sec(0.9), c = [m(0) - 12, m(2) - 12]; go("r" + l + c, () => I.layer([I.sweep(l, true, 8000), 0.75], [I.climb(c, l), 0.3]), 0, { room: 0.25 }); break; }
    // Everything in it leads to its own moment, so it is started early and arrives on time.
    case "swell": { const l = sec(1.1), c = [m(0), m(2), m(4)]; go("s" + l + c, () => { const s = I.backwards(I.layer(...c.map((p, i) => [I.bell(p, l), 0.42 - i * 0.05] as [Snd, number]), [I.strings(c.map((p) => p - 12), l, 1), 0.4], [I.filter(tap(l, 3.4, 2), "high", 5200), 0.24])); return s; }, -l, { room: 0.3 }); break; }
    case "thud": go("t" + v, () => I.layer([I.mono(0.42, (t) => Math.tanh(1.6 * Math.sin(TAU * (52 * t + 2.9 * (1 - Math.exp(-t * 34))))) * Math.exp(-t * 11)), 0.85], [I.mono(0.16, (t) => Math.sin(TAU * 128 * t) * Math.exp(-t * 32)), 0.35], [I.filter(tap(0.07, 70, v + 50), "low", 900), 0.6], [I.filter(tap(0.014, 500, v + 55), "band", 2600, 1), 0.34]), 0, { g: 0.82, room: 0.14 }); break;
    case "sub": { const l = sec(1); go("s" + l, () => I.mono(l, (t) => Math.tanh(1.7 * Math.sin(TAU * (38 * t + 3.4 * (1 - Math.exp(-t * 9))))) * Math.min(1, t * 250) * Math.exp((-t * 3) / l)), 0, { g: 0.95, room: 0 }); break; }
    case "impact": go("i", () => I.layer([I.boom(), 1], [I.tom(33, true), 0.5], [I.filter(tap(0.12, 60, 71), "band", 1900, 0.8), 0.6], [I.crash(), 0.3]), 0, { room: 0.3 }); break;
    case "shutter": [0, 0.052].forEach((at, i) => go("s" + i, () => I.layer([I.filter(tap(0.045, 150, 80 + i), "band", 2500 + i * 900, 1.2), 0.9], [I.filter(tap(0.02, 420, 84 + i), "high", 6000), 0.4], [I.mono(0.05, (t) => Math.sin(TAU * 230 * t) * Math.exp(-t * 80)), 0.24]), at, { g: 0.95 })); break;
  }
}
