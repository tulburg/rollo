/** The soundtrack, synthesized from the film itself. The preview and the export run this same code. */
import type { Film, MusicId } from "../shared/types.ts";
import { ctxFor } from "./Film.tsx";
import { defOf } from "./registry.ts";
import type { Cue } from "./own.tsx";
import { layout } from "./timeline.ts";
import { rnd } from "./motion.ts";

export const SR = 44100;
export const MUSIC: { id: MusicId; name: string; bpm: number }[] = [
  { id: "pulse", name: "Pulse", bpm: 112 }, { id: "bright", name: "Bright", bpm: 120 }, { id: "drift", name: "Drift", bpm: 84 }, { id: "night", name: "Night", bpm: 96 }, { id: "none", name: "None", bpm: 0 },
];
export const bpmOf = (m: MusicId) => MUSIC.find((x) => x.id === m)?.bpm ?? 0;

/** Every sound the picture asks for, in film time. */
export function cues(film: Film): (Cue & { scene: number })[] {
  const { slots, total } = layout(film), res: (Cue & { scene: number })[] = [];
  for (const s of slots) {
    const c = ctxFor(film, s.scene, 0, () => "", {}, s.overlap);
    for (const q of defOf(s.scene).cues(s.scene.props, c.d, c)) if (q.t >= 0 && q.t < s.scene.duration - s.overlap * 0.6) res.push({ ...q, t: s.start + q.t, scene: s.i });
    if (s.overlap) {
      const at = s.end - s.overlap, ty = s.scene.out.type;
      if (ty === "push" || ty === "zoom" || ty === "drop" || ty === "iris" || ty === "sweep") res.push({ t: at + s.overlap * 0.1, kind: "whoosh", gain: 0.9, scene: s.i });
      if (ty === "slats" || ty === "mosaic") for (let i = 0; i < 9; i++) res.push({ t: at + (i / 9) * s.overlap * 0.75, kind: "tick", gain: 0.55, pan: i / 4.5 - 1, scene: s.i });
      if (ty === "drop") res.push({ t: at + s.overlap * 0.85, kind: "thud", gain: 0.6, scene: s.i });
    }
  }
  return res.filter((q) => q.t < total).sort((a, b) => a.t - b.t);
}

type Bus = { L: Float32Array; R: Float32Array; send: Float32Array };
const TAU = Math.PI * 2, hz = (m: number) => 440 * 2 ** ((m - 69) / 12);
function put(b: Bus, at: number, len: number, pan: number, send: number, f: (t: number, i: number) => number) {
  const s = Math.round(at * SR), n = Math.min(Math.round(len * SR), b.L.length - s), l = Math.cos((pan + 1) * Math.PI / 4) * 1.414, r = Math.sin((pan + 1) * Math.PI / 4) * 1.414;
  for (let i = Math.max(0, -s); i < n; i++) { const v = f(i / SR, i), j = s + i; b.L[j] += v * l; b.R[j] += v * r; b.send[j] += v * send; }
}
const noise = (() => { const a = new Float32Array(SR * 2); let s = 22222; for (let i = 0; i < a.length; i++) { s = (s * 16807) % 2147483647; a[i] = (s / 1073741823.5) - 1; } return a; })();

function sfx(b: Bus, q: Cue, g0: number) {
  const g = (q.gain ?? 1) * g0, pan = q.pan ?? 0, v = 0.94 + rnd(q.t * 13.7) * 0.12;
  if (q.kind === "click") { put(b, q.t, 0.06, pan, 0.08, (t, i) => g * 0.34 * (noise[i] * Math.exp(-t * 620) + Math.sin(TAU * 1850 * v * t) * Math.exp(-t * 260) * 0.7)); put(b, q.t + 0.07, 0.05, pan, 0.05, (t, i) => g * 0.17 * (noise[i + 900] * Math.exp(-t * 800) + Math.sin(TAU * 2500 * v * t) * Math.exp(-t * 380) * 0.5)); }
  else if (q.kind === "tick") put(b, q.t, 0.04, pan, 0.04, (t, i) => g * 0.2 * (noise[i + ((q.t * 7919) % 9000 | 0)] * Math.exp(-t * 900) + Math.sin(TAU * 980 * v * t) * Math.exp(-t * 300) * 0.55));
  else if (q.kind === "pop") put(b, q.t, 0.16, pan, 0.2, (t) => g * 0.22 * Math.sin(TAU * (430 * v * t + 34 * (1 - Math.exp(-t * 38)))) * Math.exp(-t * 30) * Math.min(1, t * 900));
  else if (q.kind === "thud") put(b, q.t, 0.4, pan, 0.12, (t, i) => g * (0.5 * Math.sin(TAU * (48 * t + 4.2 * (1 - Math.exp(-t * 30)))) * Math.exp(-t * 12) + 0.09 * noise[i] * Math.exp(-t * 300)));
  else if (q.kind === "chime") [0, 7, 12].forEach((s, k) => put(b, q.t + k * 0.055, 1.5, pan + (k - 1) * 0.25, 0.6, (t) => { const f = hz(76 + s); return g * 0.075 * Math.sin(TAU * f * t + 1.4 * Math.exp(-t * 9) * Math.sin(TAU * f * 2.76 * t)) * Math.exp(-t * 3.6) * Math.min(1, t * 600); }));
  else {
    const len = q.kind === "rise" ? 0.85 : q.kind === "slide" ? 0.4 : 0.6, amp = q.kind === "slide" ? 0.16 : 0.22, st = (q.t * 9973) % 20000 | 0; let lo = 0, bd = 0;
    // A resonant band sweeping up then down over noise.
    put(b, q.t, len, pan, 0.25, (t, i) => { const k = t / len, sh = Math.sin(Math.PI * Math.min(1, k)) ** 2, fc = q.kind === "rise" ? 280 + 1500 * k : 420 + 2200 * sh, f = 2 * Math.sin(Math.PI * fc / SR), hi = noise[(i + st) % noise.length] - lo - 0.75 * bd; bd += f * hi; lo += f * bd; return g * amp * sh * bd; });
  }
}

const STYLES: Record<string, { bpm: number; chords: number[][]; bass: number[] }> = {
  pulse: { bpm: 112, chords: [[57, 60, 64, 67, 71], [53, 57, 60, 64, 69], [48, 55, 60, 64, 71], [55, 59, 62, 67, 69]], bass: [33, 29, 36, 31] },
  bright: { bpm: 120, chords: [[60, 64, 67, 71, 74], [57, 60, 64, 67, 72], [53, 57, 60, 64, 67], [55, 59, 62, 64, 69]], bass: [36, 33, 29, 31] },
  drift: { bpm: 84, chords: [[53, 60, 64, 67, 69], [52, 59, 62, 67, 71], [50, 57, 60, 64, 65], [48, 55, 59, 62, 64]], bass: [29, 28, 26, 24] },
  night: { bpm: 96, chords: [[50, 57, 60, 65, 69], [46, 53, 58, 62, 69], [53, 57, 60, 64, 67], [48, 55, 58, 62, 67]], bass: [26, 34, 29, 24] },
};
function music(b: Bus, id: string, total: number, g: number) {
  const S = STYLES[id]; if (!S) return;
  const beat = 60 / S.bpm, bar = beat * 4, bars = Math.ceil(total / bar), duck = new Float32Array(b.L.length).fill(1), drums = id !== "drift", endBar = Math.max(1, Math.floor((total - 2.2) / bar)), rest = endBar >= 6 ? Math.round(endBar * 0.58) : -1;
  const kicks: number[] = [];
  if (drums) for (let i = 1; i < endBar; i++) if (i !== rest) for (const x of id === "night" ? [0, 1.75, 2.5] : [0, 1, 2, 3]) kicks.push(i * bar + x * beat);
  for (const k of kicks) { const s = Math.round(k * SR), n = Math.round(beat * 0.8 * SR); for (let i = 0; i < n && s + i < duck.length; i++) duck[s + i] = Math.min(duck[s + i], 0.42 + 0.58 * (i / n) ** 0.7); }
  const pads: Bus = { L: new Float32Array(b.L.length), R: new Float32Array(b.L.length), send: b.send };
  for (let i = 0; i < bars; i++) {
    const c = S.chords[i % 4], at = i * bar, full = i > 0 && i < endBar && i !== rest, last = i >= endBar;
    if (i > endBar) break;
    c.forEach((m, j) => { const f = hz(m), d1 = 1 + 0.0022 * (j % 2 ? 1 : -1), len = bar * (last ? 1.6 : 1.12), p = (j / (c.length - 1) - 0.5) * 1.3, open = id === "night" ? 0.7 : 1; put(pads, at, len, p, 0.22, (t) => { const e = Math.min(1, t / (i ? 0.22 : 0.9)) * Math.min(1, (len - t) / (bar * 0.35)), w = TAU * f * t; return g * 0.03 * e * (Math.sin(w) + Math.sin(w * d1) + open * (0.42 * Math.sin(2 * w * d1) + 0.2 * Math.sin(3 * w) + 0.1 * Math.sin(4.004 * w))); }); });
    if (full || last) { const f = hz(S.bass[i % 4]), pat = last ? [0] : id === "pulse" ? [0, 0.75, 1.5, 2.5, 3.25] : id === "bright" ? [0, 1.5, 2, 3.5] : id === "night" ? [0, 1.75, 2.5] : [0]; for (const x of pat) { const len = last || id === "drift" ? bar * 0.95 : beat * 0.7; put(pads, at + x * beat, len, 0, 0.02, (t) => { const w = TAU * f * t; return g * 0.2 * Math.tanh(1.5 * (Math.sin(w) + 0.3 * Math.sin(2 * w))) * Math.min(1, t * 120) * Math.exp(-t * (len > 1 ? 0.9 : 3)) * Math.min(1, (len - t) * 40); }); } }
    // The melody: an arpeggio with a steady shape, and gaps so it never crowds the picture.
    if (!last) for (let s = 0; s < 16; s++) {
      const on = id === "drift" ? s % 4 === 0 || s === 10 : id === "night" ? [0, 3, 6, 10, 12].includes(s) : id === "bright" ? s % 2 === 0 || s === 7 || s === 15 : [0, 3, 6, 8, 11, 14].includes(s);
      if (!on || (i === 0 && s < 8 && id !== "bright")) continue;
      const m = c[(s * 3 + i) % c.length] + (s % 8 >= 4 ? 12 : 0) + 12, f = hz(m), ratio = id === "bright" ? 3.99 : 2, idx = id === "bright" ? 1.1 : 1.8, dec = id === "drift" ? 2.4 : id === "bright" ? 7.5 : 5.5;
      const lift = i > rest && rest > 0 ? 1.15 : i === rest ? 0.8 : 0.9; put(b, at + (s * beat) / 4, id === "drift" ? 2.2 : 0.9, rnd(s + i * 16) * 1.2 - 0.6, id === "drift" ? 0.75 : 0.42, (t) => g * lift * 0.085 * (s % 4 ? 0.72 : 1) * Math.sin(TAU * f * t + idx * Math.exp(-t * dec * 2) * Math.sin(TAU * f * ratio * t)) * Math.exp(-t * dec) * Math.min(1, t * 500));
    }
    if (drums && full) {
      for (let s = 0; s < 8; s++) if (s % 2 || id === "bright") put(b, at + (s * beat) / 2, 0.06, 0.25, 0.05, (t, k) => g * (s % 2 ? 0.075 : 0.035) * (noise[k + s * 777] - noise[k + s * 777 + 1]) * Math.exp(-t * 85));
      if (i > 1) for (const x of [1, 3]) put(b, at + x * beat, 0.22, -0.05, 0.4, (t, k) => g * 0.13 * (noise[k + 4000] * 0.7 - noise[k + 4002] * 0.5) * Math.exp(-t * 26) * (t < 0.022 ? 0.5 + 0.5 * Math.cos(t * 900) : 1));
    }
  }
  if (rest > 0) sfx(b, { t: (rest + 1) * bar - 0.85, kind: "rise", gain: 0.9 }, g);
  for (const k of kicks) put(b, k, 0.32, 0, 0, (t, i) => g * 0.42 * (Math.sin(TAU * (46 * t + 3.4 * (1 - Math.exp(-t * 42)))) * Math.exp(-t * 10) + 0.05 * noise[i] * Math.exp(-t * 400)));
  if (drums) put(b, endBar * bar, 0.7, 0, 0.3, (t) => g * 0.5 * Math.sin(TAU * (42 * t + 4 * (1 - Math.exp(-t * 36)))) * Math.exp(-t * 5.5));
  for (let i = 0; i < b.L.length; i++) { b.L[i] += pads.L[i] * duck[i]; b.R[i] += pads.R[i] * duck[i]; }
}
/** Eight damped combs and two all-passes: a small, soft room. */
function reverb(b: Bus) {
  const n = b.send.length, run = (off: number, outBuf: Float32Array) => {
    const combs = [1557, 1617, 1491, 1422, 1277, 1356].map((d) => ({ buf: new Float32Array(d + off), i: 0, lp: 0 })), aps = [225, 556].map((d) => ({ buf: new Float32Array(d + off), i: 0 }));
    for (let s = 0; s < n; s++) {
      let y = 0; const x = b.send[s] * 0.18;
      for (const c of combs) { const o = c.buf[c.i]; c.lp = o * 0.72 + c.lp * 0.28; c.buf[c.i] = x + c.lp * 0.84; if (++c.i === c.buf.length) c.i = 0; y += o; }
      for (const a of aps) { const o = a.buf[a.i], v = y + o * 0.5; a.buf[a.i] = v; y = o - v * 0.5; if (++a.i === a.buf.length) a.i = 0; }
      outBuf[s] += y * 0.42;
    }
  };
  run(0, b.L); run(23, b.R);
}

/** Brings the mix up to the loudness feeds play at. The gain is fixed, so the volume sliders still mean what they say; the limiter looks 4 ms ahead so nothing clips. */
function master(b: Bus) {
  const n = b.L.length, GAIN = 2.25, TOP = 0.74, look = Math.round(SR * 0.004), back = Math.exp(-1 / (SR * 0.09)), need = new Float32Array(n); let g = 1;
  for (let i = 0; i < n; i++) { b.L[i] *= GAIN; b.R[i] *= GAIN; const p = Math.max(Math.abs(b.L[i]), Math.abs(b.R[i])); need[i] = p > TOP ? TOP / p : 1; }
  // The lowest gain asked for in the next few milliseconds, kept in a short queue.
  const q = new Int32Array(n); let h = 0, e = 0;
  for (let i = 0, j = 0; i < n; i++) {
    for (; j < n && j <= i + look; j++) { while (e > h && need[q[e - 1]] >= need[j]) e--; q[e++] = j; }
    while (q[h] < i) h++;
    const want = need[q[h]]; g = want < g ? g + (want - g) * 0.03 : want - (want - g) * back; const s = Math.min(g, need[i]); b.L[i] *= s; b.R[i] *= s;
  }
}
export function renderSound(film: Film, file?: { L: Float32Array; R: Float32Array }): { L: Float32Array; R: Float32Array } {
  const { total } = layout(film), n = Math.max(1, Math.ceil(total * SR)), b: Bus = { L: new Float32Array(n), R: new Float32Array(n), send: new Float32Array(n) }, s = film.sound;
  if (s.music === "file" && file) { for (let i = 0; i < n && i < file.L.length; i++) { b.L[i] = file.L[i] * s.musicVolume * 0.8; b.R[i] = file.R[i] * s.musicVolume * 0.8; } }
  else if (s.music !== "none" && s.musicVolume > 0) music(b, s.music, total, s.musicVolume);
  if (s.effects) for (const q of cues(film)) sfx(b, q, s.effectsVolume);
  reverb(b);
  const fade = Math.min(1.1, total / 4) * SR;
  for (let i = 0; i < n; i++) { const g = Math.min(1, (n - i) / fade) * Math.min(1, i / 200); b.L[i] *= g; b.R[i] *= g; }
  master(b);
  return { L: b.L, R: b.R };
}
export function wav({ L, R }: { L: Float32Array; R: Float32Array }): ArrayBuffer {
  const n = L.length, buf = new ArrayBuffer(44 + n * 4), v = new DataView(buf), w = (o: number, s: string) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
  w(0, "RIFF"); v.setUint32(4, 36 + n * 4, true); w(8, "WAVEfmt "); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 2, true); v.setUint32(24, SR, true); v.setUint32(28, SR * 4, true); v.setUint16(32, 4, true); v.setUint16(34, 16, true); w(36, "data"); v.setUint32(40, n * 4, true);
  const o = new Int16Array(buf, 44); for (let i = 0; i < n; i++) { o[i * 2] = Math.max(-1, Math.min(1, L[i])) * 32700; o[i * 2 + 1] = Math.max(-1, Math.min(1, R[i])) * 32700; }
  return buf;
}
