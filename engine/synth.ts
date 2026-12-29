/** The instruments. Every sound is worked out from nothing: no samples, so nothing to license and nothing to load. */
export const SR = 44100;
export type Snd = { L: Float32Array; R: Float32Array };
const TAU = Math.PI * 2;
export const hz = (m: number) => 440 * 2 ** ((m - 69) / 12);
export const clamp = (x: number, a = 0, b = 1) => Math.max(a, Math.min(b, x));
/** The same number for the same question, always: the preview and the video have to agree. */
export const dice = (n: number) => { let x = Math.imul((n * 1000) | 0, 0x9e3779b1) ^ 0x5bd1e995; x = Math.imul(x ^ (x >>> 15), 0x85ebca6b); x = Math.imul(x ^ (x >>> 13), 0xc2b2ae35); return ((x ^ (x >>> 16)) >>> 0) / 4294967296; };
export const noise = (() => { const a = new Float32Array(SR * 3); let s = 22222; for (let i = 0; i < a.length; i++) { s = (s * 16807) % 2147483647; a[i] = s / 1073741823.5 - 1; } return a; })();
const N = noise.length;

export const make = (len: number): Snd => { const n = Math.max(1, Math.round(len * SR)); return { L: new Float32Array(n), R: new Float32Array(n) }; };
/** One voice, the same in both ears. */
export function mono(len: number, f: (t: number, i: number) => number): Snd { const n = Math.max(1, Math.round(len * SR)), L = new Float32Array(n), e = Math.min(n, 220); for (let i = 0; i < n; i++) L[i] = f(i / SR, i); for (let i = 0; i < e; i++) L[n - 1 - i] *= i / e; return { L, R: L }; }
export function wide(len: number, f: (t: number, i: number, side: number) => number): Snd { const L = mono(len, (t, i) => f(t, i, -1)).L, R = mono(len, (t, i) => f(t, i, 1)).L; return { L, R }; }
export function layer(...l: [Snd, number, number?][]): Snd { const n = Math.max(...l.map(([s, , at = 0]) => s.L.length + Math.round(at * SR))), r = { L: new Float32Array(n), R: new Float32Array(n) }; for (const [s, g, at = 0] of l) { const o = Math.round(at * SR); for (let i = 0; i < s.L.length; i++) { r.L[i + o] += s.L[i] * g; r.R[i + o] += s.R[i] * g; } } return r; }
export function backwards(s: Snd): Snd { return { L: s.L.slice().reverse(), R: s.R.slice().reverse() }; }

/** A state-variable filter that stays calm while its cutoff moves. */
export class Filter {
  private a = 0; private b = 0; private g = 0; private k = 1; private d = 1; low = 0; band = 0; high = 0;
  constructor(fc = 1000, q = 0.7) { this.set(fc, q); }
  set(fc: number, q = 0.7) { this.g = Math.tan((Math.PI * clamp(fc, 12, 19000)) / SR); this.k = 1 / q; this.d = 1 / (1 + this.g * (this.g + this.k)); }
  run(x: number) { const h = (x - (this.g + this.k) * this.a - this.b) * this.d, bd = this.g * h + this.a, lo = this.g * bd + this.b; this.a = this.g * h + bd; this.b = this.g * bd + lo; this.high = h; this.band = bd; return (this.low = lo); }
}
export function filter(s: Snd, kind: "low" | "high" | "band", fc: number | ((t: number) => number), q = 0.7): Snd {
  const one = (x: Float32Array) => { const f = new Filter(typeof fc === "number" ? fc : fc(0), q), y = new Float32Array(x.length); for (let i = 0; i < x.length; i++) { if (typeof fc !== "number" && i % 24 === 0) f.set(fc(i / SR), q); f.run(x[i]); y[i] = f[kind]; } return y; };
  const L = one(s.L); return { L, R: s.R === s.L ? L : one(s.R) };
}
const blep = (p: number, d: number) => { if (p < d) { const x = p / d; return x + x - x * x - 1; } if (p > 1 - d) { const x = (p - 1) / d; return x * x + x + x + 1; } return 0; };
export type Shape = { len: number; atk?: number; dec?: number; sus?: number; rel?: number };
/** Attack, decay, hold, release. */
export const env = ({ len, atk = 0.005, dec = 0.2, sus = 0.6, rel = 0.1 }: Shape) => (t: number) => (t < atk ? t / atk : (sus + (1 - sus) * Math.exp(-(t - atk) / (dec / 3)))) * (t > len - rel ? Math.max(0, (len - t) / rel) ** 1.4 : 1);

/** Many slightly different saws at once: the sound of big electronic chords, strings and synth brass. */
export function saws(notes: number[], o: Shape & { n?: number; cents?: number; spread?: number; cut: (t: number) => number; q?: number; seed?: number; square?: number; vib?: number; glide?: number }): Snd {
  const s = make(o.len), len = s.L.length, n = o.n ?? 5, e = env(o), amp = 0.5 / Math.sqrt(n * notes.length);
  notes.forEach((m, j) => { for (let v = 0; v < n; v++) {
    const x = n === 1 ? 0 : (v / (n - 1)) * 2 - 1, base = (hz(m) * 2 ** ((x * (o.cents ?? 14) + (dice(v + j * 7 + 3) - 0.5) * 3) / 1200)) / SR, pan = x * (o.spread ?? 0.8) * (j % 2 ? -1 : 1), l = Math.cos(((pan + 1) * Math.PI) / 4) * 1.41 * amp, r = Math.sin(((pan + 1) * Math.PI) / 4) * 1.41 * amp; let p = dice(v * 3 + j * 17 + (o.seed ?? 0)), d = base;
    for (let i = 0; i < len; i++) { if ((o.vib || o.glide) && i % 32 === 0) { const t = i / SR; d = base * (1 + (o.vib ?? 0) * Math.min(1, t * 2.5) * Math.sin(TAU * 5.2 * t + j)) * (o.glide ? 2 ** ((-o.glide * Math.exp(-t * 28)) / 12) : 1); } p += d; if (p >= 1) p -= 1; let y = 2 * p - 1 - blep(p, d); if (o.square) { let q = p + 0.5; if (q >= 1) q -= 1; y -= o.square * (2 * q - 1 - blep(q, d)); } s.L[i] += y * l; s.R[i] += y * r; }
  } });
  const f = filter(s, "low", o.cut, o.q ?? 0.8); for (let i = 0; i < len; i++) { const g = e(i / SR); f.L[i] *= g; f.R[i] *= g; } return f;
}

/* ───────────── Keys, strings and things that are struck ───────────── */
export const pluck = (m: number, len = 0.5, open = 1) => saws([m], { len, n: 3, cents: 9, spread: 0.5, atk: 0.002, dec: len * 0.8, sus: 0, rel: 0.05, square: 0.35, q: 1.5, cut: (t) => 260 + hz(m) * 1.4 + 6800 * open * Math.exp(-t * 17) });
/** A string set going by a burst of noise, as on a real guitar. */
export function guitar(m: number, len = 1.6, bright = 0.5): Snd {
  const n = Math.round(len * SR), out = new Float32Array(n), d = SR / hz(m) - 0.5, w = Math.floor(d), fr = d - w, buf = new Float32Array(w + 2), size = buf.length; const f = new Filter(1400 + 5200 * bright, 0.6); for (let i = 0; i < size; i++) buf[i] = f.run(noise[(i + ((m * 991) | 0)) % N]) - 0.75 * noise[(i + Math.floor(size * 0.2) + ((m * 991) | 0)) % N] * bright;
  let i0 = 0, last = 0; const loss = 0.9965 - 0.0022 * (hz(m) / 440); for (let i = 0; i < n; i++) { const a = buf[i0], b = buf[(i0 + 1) % size], y = a + (b - a) * (1 - fr), z = (y * (0.55 + 0.25 * bright) + last * (0.45 - 0.25 * bright)) * loss; last = y; buf[i0] = z; if (++i0 === size) i0 = 0; out[i] = y * Math.min(1, i / 40); }
  const body = filter({ L: out, R: out }, "band", 210, 1.1), g = { L: out, R: out }; return mono(len, (t, i) => (g.L[i] * 0.85 + body.L[i] * 0.5) * Math.min(1, (len - t) * 12));
}
export const marimba = (m: number, len = 0.9) => { const f = hz(m); return mono(len, (t, i) => Math.min(1, t * 1400) * (0.72 * Math.sin(TAU * f * t) * Math.exp(-t * 5.5) + 0.42 * Math.sin(TAU * f * 3.93 * t) * Math.exp(-t * 16) + 0.12 * Math.sin(TAU * f * 9.6 * t) * Math.exp(-t * 42) + 0.12 * noise[i] * Math.exp(-t * 420))); };
export const bell = (m: number, len = 2.2) => { const f = hz(m); return wide(len, (t, _, s) => Math.min(1, t * 900) * 0.62 * (Math.sin(TAU * f * t * (1 + s * 0.0006) + 1.7 * Math.exp(-t * 3.2) * Math.sin(TAU * f * 3.5 * t)) * Math.exp(-t * 2.3) + 0.35 * Math.sin(TAU * f * 2.002 * t + s) * Math.exp(-t * 3.4) + 0.12 * Math.sin(TAU * f * 5.41 * t) * Math.exp(-t * 7))); };
export const glass = (m: number, len = 1.4) => { const f = hz(m); return wide(len, (t, i, s) => Math.min(1, t * 2500) * (0.55 * Math.sin(TAU * f * t) * Math.exp(-t * 4) + 0.26 * Math.sin(TAU * f * 2.76 * t + s) * Math.exp(-t * 7) + 0.16 * Math.sin(TAU * f * 5.4 * t) * Math.exp(-t * 12) + 0.08 * Math.sin(TAU * f * 8.93 * t + s) * Math.exp(-t * 19) + 0.05 * noise[i] * Math.exp(-t * 700))); };
/** An electric piano: a soft tone with a tine that speaks up when struck hard. */
export const rhodes = (m: number, len = 1.8, hard = 0.6) => { const f = hz(m); return wide(len, (t, _, s) => { const e = Math.min(1, t * 500) * Math.exp(-t * (1.1 + f / 900)) * Math.min(1, (len - t) * 14); return e * (0.62 * Math.sin(TAU * f * t + (0.5 + 1.1 * hard) * Math.exp(-t * 3.5) * Math.sin(TAU * f * t)) + 0.2 * hard * Math.sin(TAU * f * 14 * t) * Math.exp(-t * 26)) * (1 + 0.16 * s * Math.sin(TAU * 4.6 * t)); }); };
export function piano(m: number, len = 2, hard = 0.7): Snd {
  const f = hz(m), k = 9, B = 0.0004, parts = Array.from({ length: k }, (_, i) => { const n = i + 1, x = f * n * Math.sqrt(1 + B * n * n); return x < 15000 ? { x, a: (hard ** (i * 0.42) / n ** 0.95) * (i === 6 ? 0.3 : 1), d: 0.85 + 0.55 * i + f / 900 } : null; }).filter(Boolean) as { x: number; a: number; d: number }[];
  return wide(len, (t, i, s) => { let y = 0; for (const p of parts) y += p.a * (Math.sin(TAU * p.x * t) + 0.55 * Math.sin(TAU * p.x * (1 + 0.0007 * s) * t + 1)) * (0.6 * Math.exp(-t * p.d * 3.4) + 0.4 * Math.exp(-t * p.d)); return (0.4 * y + 0.09 * hard * noise[(i >> 1) + 40] * Math.exp(-t * 130)) * Math.min(1, t * 900) * Math.min(1, (len - t) * 12); });
}
export const strings = (notes: number[], len: number, bright = 1) => saws(notes, { len, n: 6, cents: 17, spread: 1, atk: Math.min(0.35, len * 0.25), dec: 1, sus: 0.9, rel: Math.min(0.5, len * 0.3), vib: 0.0035, q: 0.6, cut: (t) => 700 + 2700 * bright * Math.min(1, t * 1.6) });
export const spiccato = (m: number, hard = 0.7) => { const s = saws([m, m], { len: 0.26, n: 5, cents: 13, spread: 0.7, atk: 0.008, dec: 0.16, sus: 0.12, rel: 0.09, q: 0.7, cut: (t) => 900 + 5200 * hard * Math.exp(-t * 14) }); return layer([s, 1], [filter(mono(0.04, (t, i) => noise[i + 300] * Math.exp(-t * 130)), "band", 2600, 1), 0.22 * hard]); };
export const brass = (notes: number[], len: number, hard = 0.8) => saws(notes, { len, n: 4, cents: 8, spread: 0.6, atk: 0.035, dec: 0.5, sus: 0.72, rel: 0.16, glide: 0.4, q: 0.9, cut: (t) => 320 + 3600 * hard * Math.min(1, t * 13) * (0.5 + 0.5 * Math.exp(-t * 2.4)) });
export const lead = (m: number, len: number, hard = 0.8) => saws([m], { len, n: 7, cents: 19, spread: 0.85, atk: 0.006, dec: 0.3, sus: 0.7, rel: 0.08, square: 0.3, vib: 0.003, glide: 0.35, q: 0.9, cut: (t) => 1900 + 7600 * hard * (0.45 + 0.55 * Math.exp(-t * 6)) });
/** A voice without words: a buzzing tone through the shape of a mouth, which opens as it sings. */
const MOUTH = { a: [780, 1180, 2650], o: [460, 860, 2500], e: [430, 1950, 2650], u: [330, 760, 2300] };
export function voice(m: number, len: number, from: keyof typeof MOUTH = "o", to: keyof typeof MOUTH = "a", breath = 0.12): Snd {
  const n = Math.round(len * SR), f0 = hz(m), res = make(len), e = env({ len, atk: 0.018, dec: 0.22, sus: 0.72, rel: Math.min(0.12, len * 0.35) });
  for (const [side, out] of [[-1, res.L], [1, res.R]] as const) for (let v = 0; v < 2; v++) {
    const fs = [0, 1, 2].map(() => new Filter()), amp = [1, 0.62, 0.34], air = new Filter(5200, 0.8); let p = dice(m + v * 5 + side), d = f0 / SR; const det = 1 + side * (v ? 0.0042 : 0.0011);
    for (let i = 0; i < n; i++) { const t = i / SR; if (i % 32 === 0) { d = (f0 * det * 2 ** ((-1.6 * Math.exp(-t * 34) + 0.16 * Math.min(1, t * 3) * Math.sin(TAU * 5.4 * t)) / 12)) / SR; const k = clamp(t / 0.09); fs.forEach((x, j) => x.set(MOUTH[from][j] + (MOUTH[to][j] - MOUTH[from][j]) * k, 7 + j * 3)); }
      p += d; if (p >= 1) p -= 1; const src = 2 * p - 1 - blep(p, d) + breath * noise[(i + v * 5000 + m * 77) % N]; let y = 0; fs.forEach((x, j) => { x.run(src); y += x.band * amp[j] * 0.34; }); air.run(noise[(i + 9000) % N]); out[i] += (y + air.high * breath * 0.12) * e(t) * 0.8; }
  } return res;
}
export const choir = (notes: number[], len: number) => { const l = notes.map((m, j) => [voice(m, len, "u", j % 2 ? "o" : "a", 0.3), 0.6 / Math.sqrt(notes.length)] as [Snd, number]), s = layer(...l), a = Math.min(0.6, len * 0.3); for (let i = 0; i < s.L.length; i++) { const t = i / SR, g = Math.min(1, t / a) * Math.min(1, (len - t) / (len * 0.3)); s.L[i] *= g; s.R[i] *= g; } return s; };

/* ───────────── Bass ───────────── */
export function bass(m: number, len: number, kind: "round" | "growl" | "slap" | "sub" | "pick" = "round"): Snd {
  const f = hz(m), e = env({ len, atk: 0.004, dec: kind === "slap" ? 0.22 : 0.5, sus: kind === "slap" ? 0.25 : 0.62, rel: 0.045 }), under = (t: number) => Math.sin(TAU * f * t + 0.35 * Math.sin(TAU * f * t));
  if (kind === "sub") return mono(len, (t, i) => Math.tanh(1.9 * Math.sin(TAU * (f * t + (f * 0.045) * (1 - Math.exp(-t * 32))))) * 0.78 * Math.min(1, t * 300) * Math.exp(-t * (0.9 / Math.max(0.4, len))) * Math.min(1, (len - t) * 18) + 0.05 * noise[i] * Math.exp(-t * 300));
  const cut = { round: (t: number) => 260 + 1500 * Math.exp(-t * 11), growl: (t: number) => 320 + 2600 * Math.exp(-t * 6.5), slap: (t: number) => 380 + 5200 * Math.exp(-t * 24), pick: (t: number) => 420 + 2300 * Math.exp(-t * 14) }[kind], s = saws([m + 12], { len, n: 3, cents: kind === "growl" ? 15 : 6, spread: 0.35, atk: 0.003, dec: 0.4, sus: 0.6, rel: 0.045, square: kind === "growl" ? 0.8 : 0.35, q: kind === "growl" ? 2.2 : 1.3, cut });
  return wide(len, (t, i, side) => Math.tanh(1.35 * (0.66 * under(t) * e(t) + 0.72 * (side < 0 ? s.L[i] : s.R[i]))) * 0.8 + (kind === "slap" ? 0.12 * noise[i + 60] * Math.exp(-t * 260) : 0));
}

/* ───────────── Drums ───────────── */
export const kick = (kind: "punch" | "deep" | "soft" | "boom" = "punch") => { const p = { punch: [49, 5.2, 46, 9.5, 0.36, 2.1], deep: [43, 4.6, 38, 6.6, 0.55, 1.8], soft: [47, 2.6, 34, 12, 0.32, 1.1], boom: [36, 6.4, 24, 3.2, 1.3, 1.9] }[kind]; return mono(p[4], (t, i) => 0.92 * Math.tanh(p[5] * Math.sin(TAU * (p[0] * t + p[1] * (1 - Math.exp(-t * p[2]))))) * Math.exp(-t * p[3]) + (kind === "soft" ? 0.05 : 0.17) * (noise[i] - noise[i + 1] * 0.6) * Math.exp(-t * 330) + (kind === "soft" ? 0 : 0.2) * Math.sin(TAU * 1700 * t) * Math.exp(-t * 520)); };
export const clap = (seed = 0) => wide(0.42, (t, i, s) => { const h = [0, 0.011, 0.021, 0.034].reduce((a, x, k) => a + (t >= x ? Math.exp(-(t - x) * (k === 3 ? 17 : 230)) * (k === 3 ? 0.8 : 0.75) : 0), 0); return noise[(i + seed * 3111 + (s > 0 ? 7100 : 0)) % N] * h; });
const clapped = (s: Snd) => layer([filter(s, "band", 1250, 1.1), 0.95], [filter(s, "band", 2700, 1), 0.55], [filter(s, "high", 5200, 0.7), 0.22]);
export const snare = (kind: "tight" | "fat" | "brush" = "tight") => { const len = kind === "fat" ? 0.5 : 0.28, k = kind === "fat" ? 13 : kind === "brush" ? 21 : 24, n = filter(wide(len, (t, i, s) => noise[(i + 1500 + (s > 0 ? 5000 : 0)) % N] * Math.exp(-t * k)), "high", kind === "brush" ? 2600 : 1500, 0.7), b = mono(len, (t) => (Math.sin(TAU * (192 * t + 1.5 * (1 - Math.exp(-t * 60)))) + 0.55 * Math.sin(TAU * 331 * t)) * Math.exp(-t * 24)); return layer([n, 0.62], [b, kind === "brush" ? 0.12 : 0.5], [filter(mono(0.02, (t, i) => noise[i + 77] * Math.exp(-t * 500)), "high", 3000), 0.5]); };
const METAL = [2.03, 3.07, 4.19, 5.43, 6.79, 8.21];
const metal = (len: number, dec: number, base = 540, seed = 0) => filter(wide(len, (t, i, s) => { let y = 0; for (const r of METAL) y += Math.sin(TAU * base * r * t * (1 + s * 0.002) + seed) > 0 ? 1 : -1; return (y / 9 + 0.75 * noise[(i + seed * 971 + (s > 0 ? 3000 : 0)) % N]) * Math.exp(-t * dec); }), "high", 7200, 0.8);
export const hat = (open = false, seed = 0) => metal(open ? 0.34 : 0.07, open ? 12 : 72, 540 + seed * 9, seed);
export const crash = () => { const s = metal(2.6, 1.7, 420); return layer([s, 0.85], [filter(wide(2.6, (t, i, x) => noise[(i + (x > 0 ? 9000 : 0)) % N] * Math.exp(-t * 2.4)), "high", 3400), 0.3]); };
export const ride = () => layer([metal(0.7, 6, 610), 0.5], [mono(0.5, (t) => (Math.sin(TAU * 3140 * t) + 0.6 * Math.sin(TAU * 4710 * t)) * Math.exp(-t * 10)), 0.13]);
export const shaker = (seed = 0) => filter(wide(0.1, (t, i, s) => noise[(i + seed * 1733 + (s > 0 ? 4000 : 0)) % N] * Math.min(1, t * 70) * Math.exp(-t * 46)), "band", 7600, 0.9);
export const rim = () => mono(0.09, (t, i) => (Math.sin(TAU * 1720 * t) * 0.6 + Math.sin(TAU * 480 * t) * 0.6) * Math.exp(-t * 75) + 0.3 * noise[i] * Math.exp(-t * 500));
export const block = (m: number) => { const f = hz(m); return mono(0.16, (t) => (Math.sin(TAU * f * t) + 0.42 * Math.sin(TAU * f * 2.42 * t)) * 0.62 * Math.exp(-t * 36) * Math.min(1, t * 3000)); };
export const conga = (m: number, slap = 0) => { const f = hz(m); return mono(0.34, (t, i) => 0.8 * Math.sin(TAU * (f * t + 0.9 * (1 - Math.exp(-t * 50)))) * Math.exp(-t * 13) + (0.12 + 0.4 * slap) * noise[i + 500] * Math.exp(-t * (slap ? 90 : 210))); };
export const tom = (m: number, big = false) => { const f = hz(m), len = big ? 1.4 : 0.5; return wide(len, (t, i, s) => 0.85 * Math.tanh(1.5 * Math.sin(TAU * (f * t + f * 0.021 * (1 - Math.exp(-t * 24))) + s * 0.12)) * Math.exp(-t * (big ? 4 : 9)) + (big ? 0.13 : 0.1) * noise[(i >> 1) + 900 + (s > 0 ? 2500 : 0)] * Math.exp(-t * (big ? 26 : 70))); };
export const snap = () => filter(wide(0.2, (t, i, s) => (noise[(i + 2222 + (s > 0 ? 6000 : 0)) % N] * (Math.exp(-t * 240) + (t > 0.014 ? 0.8 * Math.exp(-(t - 0.014) * 60) : 0)))), "band", 2300, 1.7);
export const claps = (seed = 0) => clapped(clap(seed));

/* ───────────── Between the notes ───────────── */
/** Air that gathers and lets go. `up` climbs to its end; otherwise it falls away from its start. */
export const sweep = (len: number, up = true, top = 9000) => { const s = wide(len, (_, i, x) => noise[(i + (x > 0 ? 40000 : 0)) % N]), k = (t: number) => clamp(up ? t / len : 1 - t / len), f = filter(s, "band", (t) => 220 + top * k(t) ** 2.2, 1.3); for (let i = 0; i < f.L.length; i++) { const g = k(i / SR) ** (up ? 2 : 1.5); f.L[i] *= g; f.R[i] *= g; } return f; };
/** Chord notes climbing into the drop. */
export const climb = (notes: number[], len: number) => { const s = saws(notes, { len, n: 5, cents: 22, spread: 1, atk: len * 0.6, dec: 1, sus: 1, rel: 0.03, glide: 0, q: 1.6, cut: (t) => 300 + 7200 * (t / len) ** 2.4 }); for (let i = 0; i < s.L.length; i++) { const t = i / SR, k = t / len, g = 0.35 + 0.65 * k, tr = 0.72 + 0.28 * Math.sign(Math.sin(TAU * t * (4 + 12 * k * k))); s.L[i] *= g * tr; s.R[i] *= g * tr; } return s; };
export const boom = () => layer([mono(2.4, (t) => 0.95 * Math.tanh(2 * Math.sin(TAU * (33 * t + 5.6 * (1 - Math.exp(-t * 13))))) * Math.exp(-t * 2.1) * Math.min(1, t * 400)), 1], [filter(wide(1.6, (t, i, s) => noise[((i >> 1) + (s > 0 ? 20000 : 0)) % N] * Math.exp(-t * 4.2)), "low", 1500), 0.4], [filter(wide(0.3, (t, i, s) => noise[(i + (s > 0 ? 8000 : 0)) % N] * Math.exp(-t * 28)), "high", 2200), 0.32]);
