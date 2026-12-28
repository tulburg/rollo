export const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const mix = (a: number, b: number, k: number) => a + (b - a) * k;
export type Ease = (k: number) => number;

/** CSS-style cubic bezier. */
export function bezier(x1: number, y1: number, x2: number, y2: number): Ease {
  const f = (a: number, b: number, s: number) => 3 * a * s * (1 - s) ** 2 + 3 * b * s * s * (1 - s) + s ** 3;
  return (x) => {
    if (x <= 0) return 0;
    if (x >= 1) return 1;
    let lo = 0, hi = 1, s = x;
    for (let i = 0; i < 24; i++) { const v = f(x1, x2, s); if (Math.abs(v - x) < 1e-5) break; if (v < x) lo = s; else hi = s; s = (lo + hi) / 2; }
    return f(y1, y2, s);
  };
}
export const out = bezier(0.16, 1, 0.3, 1);
export const inOut = bezier(0.76, 0, 0.18, 1);
export const glide = bezier(0.6, 0, 0.1, 1);
export const inn = bezier(0.6, 0, 0.9, 0.4);
export const linear: Ease = (k) => k;

/** Progress of a move that starts at `at` and lasts `d` seconds. */
export const seg = (t: number, at: number, d: number, e: Ease = out) => e(clamp((t - at) / Math.max(d, 1e-4)));

/** Closed-form damped spring from 0 to 1: any time can be asked for directly, so scrubbing is exact. */
export function spring(t: number, at = 0, hz = 1.9, z = 0.62) {
  const s = t - at;
  if (s <= 0) return 0;
  const w = hz * 2 * Math.PI, wd = w * Math.sqrt(1 - z * z);
  return 1 - Math.exp(-z * w * s) * (Math.cos(wd * s) + ((z * w) / wd) * Math.sin(wd * s));
}
/** Same number for the same input, always. */
export const rnd = (n: number) => { const s = Math.sin(n * 127.1 + 11.7) * 43758.5453; return s - Math.floor(s); };
export const wave = (t: number, period: number, phase = 0) => Math.sin((t / period + phase) * Math.PI * 2);

/** Moves through a list of timed stops, easing between each pair. */
export function track(t: number, stops: { at: number; d?: number; v: number[] }[], e: Ease = glide): number[] {
  let v = stops[0].v;
  for (let i = 1; i < stops.length; i++) {
    const s = stops[i], k = seg(t, s.at, s.d ?? 0.8, e);
    if (k <= 0) break;
    v = v.map((a, j) => mix(a, s.v[j], k));
  }
  return v;
}
