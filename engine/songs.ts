/** The music. Seven songs, each with its own band, beat and tune, arranged anew around every film: it opens, grows, holds its breath, and drops on the film's biggest scene. */
import type { Direction, Film, MusicId, MusicModel } from "../shared/types.ts";
import { cutsOf, direction, kindFor, kindOf, placed, type Placed } from "./directions.ts";
import { layout } from "./timeline.ts";
import * as I from "./synth.ts";
import { dice, SR, type Snd } from "./synth.ts";

export const MUSIC: { id: MusicId; name: string; bpm: number }[] = [
  { id: "pulse", name: "Pulse", bpm: 112 }, { id: "bright", name: "Bright", bpm: 120 }, { id: "bounce", name: "Bounce", bpm: 124 }, { id: "rush", name: "Rush", bpm: 128 }, { id: "grand", name: "Grand", bpm: 92 }, { id: "night", name: "Night", bpm: 96 }, { id: "drift", name: "Drift", bpm: 84 }, { id: "none", name: "None", bpm: 0 },
];
export const SONGS = MUSIC.map((m) => m.id).filter((m) => m !== "none") as string[];

/* ───────────── The desk ───────────── */
export type Bus = { L: Float32Array; R: Float32Array };
export type Desk = { drums: Bus; low: Bus; band: Bus; top: Bus; fx: Bus; room: Bus; echo: Bus };
export const bus = (n: number): Bus => ({ L: new Float32Array(n), R: new Float32Array(n) });
/** Every note is made once and then only copied. */
const shelf = new Map<string, Snd>(); let kept = 0;
export function once(key: string, f: () => Snd): Snd { let s = shelf.get(key); if (s) return s; s = f(); kept += s.L.length; if (kept > 30e6) { shelf.clear(); kept = s.L.length; } shelf.set(key, s); return s; }
export type At = { g?: number; pan?: number; room?: number; echo?: number };
export function put(d: Desk, b: Bus, s: Snd, at: number, { g = 1, pan = 0, room = 0, echo = 0 }: At = {}) {
  const o = Math.round(at * SR), n = Math.min(s.L.length, b.L.length - o), l = g * Math.min(1, 1 - pan), r = g * Math.min(1, 1 + pan);
  for (let i = Math.max(0, -o); i < n; i++) { const a = s.L[i] * l, c = s.R[i] * r, j = o + i; b.L[j] += a; b.R[j] += c; if (room) { d.room.L[j] += a * room; d.room.R[j] += c * room; } if (echo) { d.echo.L[j] += a * echo; d.echo.R[j] += c * echo; } }
}

/* ───────────── The songs ───────────── */
/** Notes are steps of the scale, 0 the home note, 7 an octave up, so no note can be a wrong one. A tune is [sixteenth, step of the scale, length in sixteenths] over four bars. */
type Tune = [number, number, number][];
type Voice = "pluck" | "guitar" | "marimba" | "bell" | "glass" | "rhodes" | "piano" | "voice" | "lead" | "brass" | "spiccato" | "strings";
type Song = {
  bpm: number; swing?: number; home: number; scale: number[]; a: number[]; b: number[]; tune: Tune; tuneAt: number;
  /** Who plays the tune: softly at the start, in the chorus, and joining in at the drop. */ soft: Voice; sing: Voice[]; join: Voice[];
  comp: { v: Voice; steps: string; len: number; g: number }; arp?: { v: Voice; steps: string; g: number; up?: number };
  low: { kind: Parameters<typeof I.bass>[2]; at: number; verse: [number, number, number][]; full: [number, number, number][] };
  kick: { kind: Parameters<typeof I.kick>[0]; verse: string; full: string }; back: { kind: "clap" | "snare" | "both" | "snap" | "tom"; steps: string; g: number }; hat: { verse: string; full: string; open?: string }; hand?: { steps: string; notes: number[]; kind: "conga" | "block" | "rim" | "tom" }; shake?: string;
  pad: "saws" | "strings" | "choir" | "rhodes"; pump: number; hall: number;
};
const MINOR = [0, 2, 3, 5, 7, 8, 10], MAJOR = [0, 2, 4, 5, 7, 9, 11], DORIAN = [0, 2, 3, 5, 7, 9, 10];
export const BOOK: Record<string, Song> = {
  // A late, warm house groove with a sung hook.
  pulse: { bpm: 112, home: 57, scale: MINOR, a: [0, 5, 2, 6], b: [5, 6, 0, 2], tuneAt: 12, soft: "pluck", sing: ["voice", "pluck"], join: ["bell", "lead"],
    tune: [[0, 4, 2], [3, 4, 2], [6, 2, 2], [8, 2, 2], [11, 1, 2], [14, 0, 2], [16, 0, 2], [19, 2, 2], [22, 4, 2], [24, 5, 3], [28, 4, 3], [32, 4, 2], [35, 4, 2], [38, 2, 2], [40, 2, 2], [43, 3, 2], [46, 4, 2], [48, 6, 3], [52, 5, 2], [54, 3, 2], [56, 1, 3], [60, 3, 3]],
    comp: { v: "rhodes", steps: "x..x..x...x..x..", len: 2.4, g: 0.34 }, arp: { v: "pluck", steps: "x.x.xx.x.x.xx.x.", g: 0.2, up: 12 }, low: { kind: "round", at: -24, verse: [[0, 0, 3], [6, 0, 2], [10, 7, 2], [14, 4, 2]], full: [[0, 0, 2], [3, 0, 2], [6, 7, 2], [8, 0, 2], [11, 4, 2], [14, 7, 1], [15, 6, 1]] },
    kick: { kind: "punch", verse: "x...x...x...x...", full: "x...x...x...x..." }, back: { kind: "both", steps: "....x.......x...", g: 0.5 }, hat: { verse: "..-...-...-...-.", full: "-.o--.o--.o--.o-", open: "..x...x...x...x." }, hand: { steps: "...x..x....x.x..", notes: [62, 57, 65], kind: "conga" }, shake: "x-o-x-o-x-o-x-oo", pad: "saws", pump: 0.62, hall: 0.3 },
  // Sunny and sing-along: marimba, piano, hand claps and a whistling top.
  bright: { bpm: 120, home: 60, scale: MAJOR, a: [3, 4, 2, 5], b: [5, 3, 0, 4], tuneAt: 0, soft: "marimba", sing: ["marimba", "glass", "piano"], join: ["voice", "bell"],
    tune: [[0, 7, 1], [2, 7, 1], [4, 9, 2], [6, 7, 2], [8, 5, 3], [12, 7, 3], [16, 8, 1], [18, 8, 1], [20, 9, 2], [22, 8, 2], [24, 6, 3], [28, 4, 3], [32, 9, 1], [34, 9, 1], [36, 8, 2], [38, 6, 2], [40, 4, 3], [44, 6, 3], [48, 7, 2], [50, 9, 2], [52, 7, 2], [54, 5, 2], [56, 9, 3], [60, 8, 2], [62, 9, 2]],
    comp: { v: "piano", steps: "x..x..x.x..x..x.", len: 1.6, g: 0.3 }, arp: { v: "guitar", steps: "x.xx.xx.x.xx.xx.", g: 0.26 }, low: { kind: "pick", at: -24, verse: [[0, 0, 4], [6, 0, 2], [8, 0, 4], [14, 4, 2]], full: [[0, 0, 2], [3, 0, 1], [4, 7, 2], [6, 0, 2], [8, 0, 2], [11, 0, 1], [12, 4, 2], [14, 6, 2]] },
    kick: { kind: "punch", verse: "x.......x..x....", full: "x...x...x...x..." }, back: { kind: "clap", steps: "....x.......x...", g: 0.62 }, hat: { verse: "x.-.x.-.x.-.x.-.", full: "x-o-x-o-x-o-x-o-", open: "..............x." }, hand: { steps: "..x..x..x..x.xx.", notes: [79, 74, 81], kind: "block" }, shake: "o-x-o-x-o-x-o-x-", pad: "strings", pump: 0.72, hall: 0.22 },
  // Funk: slapped bass, muted guitar, congas and a cheeky voice.
  bounce: { bpm: 124, swing: 0.12, home: 52, scale: DORIAN, a: [0, 0, 3, 3], b: [2, 3, 0, 0], tuneAt: 12, soft: "rhodes", sing: ["voice", "rhodes"], join: ["brass", "glass"],
    tune: [[0, 7, 2], [3, 7, 1], [6, 6, 2], [8, 4, 2], [11, 6, 1], [14, 7, 2], [16, 7, 2], [19, 9, 1], [22, 7, 2], [24, 6, 3], [28, 4, 3], [32, 7, 2], [35, 7, 1], [38, 5, 2], [40, 3, 2], [43, 5, 1], [46, 7, 2], [48, 7, 1], [51, 8, 1], [54, 7, 2], [56, 5, 3], [60, 6, 2], [62, 7, 1]],
    comp: { v: "guitar", steps: "..x..x....x..x.x", len: 0.35, g: 0.4 }, arp: { v: "pluck", steps: "..x...x..x....x.", g: 0.18, up: 12 }, low: { kind: "slap", at: -12, verse: [[0, 0, 2], [3, 0, 1], [7, 7, 1], [10, 4, 2], [14, 6, 1]], full: [[0, 0, 2], [3, 7, 1], [4, 0, 1], [6, 4, 1], [7, 6, 1], [10, 0, 2], [13, 7, 1], [14, 6, 1], [15, 4, 1]] },
    kick: { kind: "punch", verse: "x......x..x.....", full: "x...x..xx.x.x..." }, back: { kind: "both", steps: "....x.......x...", g: 0.58 }, hat: { verse: "x.o.x.o.x.o.x.oo", full: "x-oxx-o-x-oxx-oo", open: "......x.......x." }, hand: { steps: "x..x.xx.x.x..xx.", notes: [60, 67, 64], kind: "conga" }, shake: "xoxoxoxoxoxoxoxo", pad: "rhodes", pump: 0.7, hall: 0.2 },
  // Festival size: wall-of-sound chords, a tune that climbs, and a drop.
  rush: { bpm: 128, home: 53, scale: MINOR, a: [5, 6, 0, 2], b: [5, 6, 4, 0], tuneAt: 12, soft: "piano", sing: ["pluck", "voice"], join: ["lead", "lead", "bell"],
    tune: [[0, 9, 3], [4, 9, 2], [6, 10, 2], [8, 9, 2], [10, 7, 3], [14, 7, 2], [16, 10, 3], [20, 10, 2], [22, 11, 2], [24, 10, 2], [26, 8, 3], [30, 7, 2], [32, 11, 3], [36, 11, 2], [38, 13, 2], [40, 11, 2], [42, 9, 3], [46, 9, 2], [48, 11, 3], [52, 9, 2], [54, 8, 2], [56, 9, 3], [60, 7, 3]],
    comp: { v: "brass", steps: "x..x..x..x..x.x.", len: 0.7, g: 0.34 }, arp: { v: "pluck", steps: "xxxxxxxxxxxxxxxx", g: 0.2, up: 12 }, low: { kind: "growl", at: -24, verse: [[0, 0, 6], [8, 0, 6]], full: [[0, 0, 2], [2, 0, 1], [3, 0, 2], [6, 0, 2], [8, 0, 1], [10, 0, 2], [12, 7, 2], [14, 0, 2]] },
    kick: { kind: "punch", verse: "x...x...x...x...", full: "x...x...x...x..." }, back: { kind: "both", steps: "....x.......x...", g: 0.6 }, hat: { verse: "..x...x...x...x.", full: "-ox--ox--ox--ox-", open: "..x...x...x...x." }, hand: { steps: "...x..x...x..x..", notes: [50, 45, 53], kind: "tom" }, shake: "o-x-o-x-o-x-o-x-", pad: "saws", pump: 0.42, hall: 0.34 },
  // An orchestra finding out how big it is.
  grand: { bpm: 92, home: 50, scale: MAJOR, a: [0, 4, 5, 3], b: [3, 4, 5, 5], tuneAt: 12, soft: "piano", sing: ["strings", "piano"], join: ["brass", "voice", "bell"],
    tune: [[0, 4, 7], [8, 2, 4], [12, 4, 4], [16, 6, 7], [24, 4, 4], [28, 6, 4], [32, 7, 7], [40, 9, 4], [44, 8, 4], [48, 7, 7], [56, 5, 4], [60, 6, 4]],
    comp: { v: "piano", steps: "x...x...x...x...", len: 1.8, g: 0.26 }, arp: { v: "spiccato", steps: "x.xxx.xxx.xxx.xx", g: 0.68 }, low: { kind: "sub", at: -12, verse: [[0, 0, 15]], full: [[0, 0, 7], [8, 0, 5], [14, 4, 2]] },
    kick: { kind: "deep", verse: "x...............", full: "x.....x.x......." }, back: { kind: "tom", steps: "....x..x....x.xx", g: 0.62 }, hat: { verse: "................", full: "x.-.x.-.x.-.x.-." }, hand: { steps: "x..x..x.x..x..xx", notes: [45, 41, 48], kind: "tom" }, pad: "strings", pump: 0.86, hall: 0.55 },
  // Low lights: a long bass, a bell that will not leave your head, and quick hats.
  night: { bpm: 96, home: 50, scale: MINOR, a: [0, 5, 3, 6], b: [5, 6, 0, 0], tuneAt: 24, soft: "bell", sing: ["bell", "voice"], join: ["strings", "glass"],
    tune: [[0, 4, 2], [3, 2, 2], [6, 4, 3], [10, 5, 2], [12, 4, 3], [16, 2, 2], [19, 0, 2], [22, 2, 3], [26, 3, 2], [28, 2, 3], [32, 5, 2], [35, 3, 2], [38, 5, 3], [42, 7, 2], [44, 5, 3], [48, 3, 2], [51, 1, 2], [54, 3, 2], [56, 6, 3], [60, 4, 3]],
    comp: { v: "rhodes", steps: "x.....x.........", len: 2.6, g: 0.4 }, arp: { v: "guitar", steps: "..x...x..x....x.", g: 0.24, up: 12 }, low: { kind: "sub", at: -24, verse: [[0, 0, 7], [10, 0, 5]], full: [[0, 0, 5], [7, 0, 3], [10, 0, 3], [14, 7, 2]] },
    kick: { kind: "deep", verse: "x.........x.....", full: "x......x..x....." }, back: { kind: "both", steps: "........x.......", g: 0.72 }, hat: { verse: "x.x.x.x.x.x.x.x.", full: "x.x.x.xxx.x.xxxx", open: "......x........." }, hand: { steps: "...x......x..x..", notes: [77, 72, 80], kind: "rim" }, pad: "choir", pump: 0.7, hall: 0.4 },
  // A slow Sunday: felt piano, a real-sounding guitar and a soft beat behind the beat.
  drift: { bpm: 84, swing: 0.2, home: 53, scale: MAJOR, a: [1, 4, 0, 5], b: [3, 2, 1, 4], tuneAt: 12, soft: "piano", sing: ["piano", "guitar"], join: ["strings", "bell"],
    tune: [[0, 5, 5], [6, 7, 5], [12, 8, 4], [16, 8, 5], [22, 6, 5], [28, 4, 4], [32, 9, 5], [38, 8, 2], [40, 7, 4], [44, 4, 4], [48, 5, 5], [54, 7, 2], [56, 9, 4], [60, 7, 4]],
    comp: { v: "rhodes", steps: "x......x..x.....", len: 2.2, g: 0.44 }, arp: { v: "guitar", steps: "x..x.x..x..x.x..", g: 0.34 }, low: { kind: "round", at: -24, verse: [[0, 0, 7], [10, 4, 4]], full: [[0, 0, 5], [6, 4, 2], [8, 7, 4], [13, 4, 3]] },
    kick: { kind: "soft", verse: "x.........x.....", full: "x......x..x....." }, back: { kind: "snap", steps: "....x.......x...", g: 0.7 }, hat: { verse: "..-...-...-...-.", full: "x.o.x.o.x.o.x.oo" }, hand: { steps: "...x......x.....", notes: [72, 69, 76], kind: "block" }, shake: "o-x-o-x-o-x-o-x-", pad: "strings", pump: 0.85, hall: 0.42 },
};
const LEVEL: Record<string, number> = { pulse: 1, bright: 1, bounce: 1, rush: 0.92, grand: 1.1, night: 1.05, drift: 1.15 };

/* ───────────── Fitting a song to a film ───────────── */
export type Bar = { kind: "intro" | "verse" | "chorus" | "bridge" | "break" | "drop" | "end"; i: number; n: number };
export type Shape = { id: string; bpm: number; beat: number; bar: number; /** When the first whole bar starts. What comes before it is a pickup. */ from: number; /** The bar the music drops on, or -1. */ peak: number; /** The bar of the last hit. */ end: number; bars: Bar[]; key: number; seed: number; /** The directions as they are played, on whole bars. */ parts: Part[] };
export type Part = Direction & { from: number; to: number };
/** When a bar starts. The last hit is on its cut, so the bar before it may be shorter or longer than the others. */
export const barAt = (s: Pick<Shape, "from" | "bar" | "end"> & { hit?: number }, b: number) => (b === s.end && s.hit !== undefined ? s.hit : s.from + b * s.bar);
const seedOf = (f: Film) => [...(f.id + f.sound.music)].reduce((a, c) => (Math.imul(a, 31) + c.charCodeAt(0)) >>> 0, 7);
/** The scene the music drops on: the one that was chosen, or the start of one a little past the middle. */
export function dropScene(film: Film): string | undefined {
  const { slots, total } = layout(film); if (film.sound.drop === "none") return undefined; if (film.sound.drop && slots.some((s) => s.scene.id === film.sound.drop && s.i)) return film.sound.drop;
  let best: string | undefined, d = 0.18; for (const s of slots) { const x = Math.abs(s.start / total - 0.58); if (s.i && s.i < slots.length - 1 && x < d) { d = x; best = s.scene.id; } } return best;
}
/** Finds the beat for a film: the drop is on the first beat of a bar, the last hit is on a beat, and the tempo bends by a few percent at most. */
function grid(bpm: number, drop: number, end: number, total: number): { bar: number; from: number; peak: number; end: number } {
  const B = 240 / bpm; if (!(drop > 0)) { let best = { c: 9e9, m: 4 }; for (let m = 1; m < 2000; m++) { const bend = Math.abs(end / (m / 4) / B - 1); if (bend < 0.09 || m === 1) { const c = bend / 0.09 + (m % 4 ? 0.6 : 0); if (c < best.c) best = { c, m }; } else if (end / (m / 4) < B * 0.9) break; } const bar = end / (best.m / 4); return { bar, from: 0, peak: -1, end: Math.max(1, Math.round(best.m / 4)) }; }
  let best = { c: 9e9, bar: B, m: 0 }; const at = (end - drop) / (B / 4);
  for (let m = Math.max(2, Math.floor(at * 0.91)); m <= Math.ceil(at * 1.1); m++) { const bar = ((end - drop) / m) * 4, bend = Math.abs(bar / B - 1), r = (drop / bar) % 1, off = Math.min(r, 1 - r); if (bend > 0.09) continue; const c = bend / 0.09 + (m % 4 ? 0.7 : 0) + off * 1.6; if (c < best.c) best = { c, bar, m }; }
  if (!best.m) { /* Too close together for any beat: the drop decides, the last hit is where it is. */ const n = Math.max(1, Math.round(drop / B)), b = drop / n; best.bar = Math.abs(b / B - 1) < 0.09 ? b : B; }
  const { bar } = best, peak = Math.max(1, Math.ceil(drop / bar - 0.3)), from = drop - peak * bar; return { bar, from, peak, end: peak + Math.max(1, Math.round((end - drop) / bar)) };
}
/** The song as this film asks for it. The first set of directions comes from the scenes; after that the person decides. */
export function shape(film: Film): (Shape & { hit: number }) | null {
  const id = film.sound.music, S = BOOK[id]; if (!S) return null; const { slots, total } = layout(film); if (!(total > 1)) return null;
  const seed = seedOf(film), key = [0, 2, -2, 1, -1, 3][seed % 6], cuts = cutsOf(film), own = placed(film), B = 240 / S.bpm;
  // The last hit is on the last cut, unless that picture stays so long that the music would be over before it.
  const last = cuts[cuts.length - 1].t, rest = total - last, usual = cuts.length > 1 && rest >= 1 && rest < 4 * B ? last : Math.max(total * 0.5, total - Math.min(1.6 * B, 3.6)), said = own.find((d) => d.kind === "end" && d.t > 0.5), end = Math.min(said?.t ?? usual, total - 0.4);
  /** With several drops, the longest is the one the song is built around. */ const span = (i: number) => (own[i + 1]?.t ?? total) - own[i].t, main = own.map((d, i) => ({ d, i })).filter(({ d }) => d.kind === "drop" && d.t > B * 0.6 && d.t < end - 0.8).sort((a, b) => span(b.i) - span(a.i))[0]?.d;
  const top = own.length ? main?.t : cuts.find((c) => c.id === dropScene(film))?.t, g = grid(S.bpm, top !== undefined && top > B * 0.6 && top < end - B * 0.9 ? top : 0, end, total), { bar, peak } = g;
  const bars: Bar[] = [], starts: { d?: Placed; b: number; kind: Bar["kind"] }[] = [], add = (kind: Bar["kind"], n: number, d?: Placed) => { if (n > 0) starts.push({ d, b: bars.length, kind }); for (let i = 0; i < n; i++) bars.push({ kind, i, n }); };
  if (own.length) {
    const l = own.filter((d) => d.kind !== "end" && d.t < end), at = l.map((d) => (d.t === top && peak > 0 ? peak : Math.round((d.t - g.from) / bar))); const k = peak > 0 ? l.findIndex((d) => d.t === top) : -1;
    // Every direction gets at least one bar, as long as there are bars left to give.
    at[0] = 0; for (let i = 1; i < l.length; i++) if (i !== k) at[i] = Math.max(at[i], at[i - 1] + 1); for (let i = l.length - 1; i > 0; i--) if (i !== k) at[i] = Math.min(at[i], (i + 1 < l.length ? at[i + 1] : g.end) - 1);
    if (l.length) l.forEach((d, i) => { const to = Math.min(g.end, i + 1 < l.length ? at[i + 1] : g.end); add(kindOf(d.kind).plays, to - Math.max(bars.length, at[i]), d); }); else add("chorus", g.end);
  } else {
    const body = (from: number, to: number, kinds: Bar["kind"][], early = false) => { let left = to - from, k = 0; if (early && left <= 4 && left >= 2 && kinds[1]) { /* A short film hears the tune early too. */ add(kinds[0], left >> 1); add(kinds[1], left - (left >> 1)); return; } while (left > 0) { const size = left >= 8 || left <= 4 ? Math.min(4, left) : left - 4; add(kinds[k++ % kinds.length], size); left -= size; } };
    const stop = peak > 0 ? peak : g.end, intro = stop >= 7 ? 2 : stop >= 3 ? 1 : 0, hush = peak > 0 ? (stop - intro >= 5 ? 2 : stop - intro >= 2 ? 1 : 0) : 0;
    add("intro", intro); body(intro, stop - hush, stop - hush - intro <= 4 && peak < 0 ? ["chorus"] : ["verse", "chorus", "bridge", "chorus"], true); add("break", hush); if (peak > 0) { const left = g.end - peak; if (left <= 10) add("drop", left); else { add("drop", 8); body(0, left - 8, ["bridge", "drop", "drop"]); } }
  }
  const stop = bars.length; add("end", 1, said); const s = { id, bpm: 240 / bar, beat: bar / 4, bar, from: g.from, peak, end: stop, hit: end, bars, key, seed, parts: [] as Part[] };
  s.parts = starts.map((x, i): Part => { const from = i ? barAt(s, x.b) : 0, { t: _, ...d } = x.d ?? { t: 0, id: "auto" + i, kind: kindFor(x.kind), at: 0 }; return { ...d, from, to: i + 1 < starts.length ? barAt(s, starts[i + 1].b) : total }; });
  return s;
}
/** The directions as the person would have written them, so that the first change to one keeps all the others. */
export const written = (film: Film): Direction[] => film.sound.directions?.length ? film.sound.directions : (shape(film)?.parts ?? []).map((p) => direction(film, p.kind, p.from, { id: p.id }));
/** What a song must match to belong to this film: its beat, and what happens when. */
export function cutKey(film: Film): string { const s = shape(film); return s ? [film.sound.music, layout(film).total.toFixed(2), ...s.parts.map((p) => p.kind + p.from.toFixed(2))].join(" ") : ""; }
/** Everything the person said about the music, in words. */
export const wordsOf = (film: Film) => [film.sound.style ?? "", ...(film.sound.directions ?? []).flatMap((d) => (d.say ? [d.id + " " + d.say] : []))].join("\n");
/** The finished song, while it still fits the film. Otherwise Rollo's own band plays. */
/** The music models a film can choose from. Rollo's band is always here, plays at once, and is the sketch for the others. */
export const MODELS: { id: MusicModel; name: string }[] = [{ id: "band", name: "Rollo\u2019s band" }, { id: "ace", name: "ACE Music V1 Flash" }];
export const modelOf = (film: Film): MusicModel => film.sound.model ?? (film.sound.takes?.length ? "ace" : "band");
export function takeOf(film: Film) { if (modelOf(film) === "band") return; const t = film.sound.takes?.find((x) => x.id === film.sound.take); return t && t.cut === cutKey(film) ? t : undefined; }
/** The music file a film plays, if it plays one: the person's own, or the finished song while it fits. */
export const fileOf = (film: Film) => (film.sound.music === "file" ? film.sound.file : takeOf(film)?.file);
export const bpmOf = (m: MusicId) => MUSIC.find((x) => x.id === m)?.bpm ?? 0;
export const tempoOf = (film: Film) => (film.sound.music === "file" ? 0 : shape(film)?.bpm ?? bpmOf(film.sound.music));

export const note = (S: Song, key: number, step: number) => S.home + key + S.scale[((step % 7) + 7) % 7] + 12 * Math.floor(step / 7);
export const chordAt = (s: Shape, bar: number) => { const S = BOOK[s.id], b = s.bars[Math.min(bar, s.bars.length - 1)], l = b.kind === "bridge" ? S.b : S.a; return b.kind === "end" ? homeOf(S) : l[b.i % 4]; };
/** A song that starts away from home still ends there. */
const homeOf = (S: Song) => (S.scale === MINOR && S.a[3] === 2 ? 2 : 0);
/** The notes in the air at a moment, for effects that want to be in tune. */
export function harmony(film: Film): (t: number) => number[] {
  const s = shape(film); if (!s) return () => [0, 2, 4, 7, 9].map((x) => x + 72); const S = BOOK[s.id];
  return (t) => { const c = chordAt(s, Math.max(0, Math.floor((t - s.from) / s.bar + 0.02))); return [0, 2, 4, 7, 9].map((x) => 60 + (((note(S, s.key, c + x) - 60) % 12) + 12) % 12).sort((a, b) => a - b).map((m) => m + 12); };
}

function play(v: Voice, m: number, len: number, hard: number): Snd {
  const h = Math.round(hard * 4) / 4, l = Math.round(len * 50) / 50, tail = { pluck: 0.45, guitar: 1.3, marimba: 0.9, bell: 2.2, glass: 1.3, rhodes: Math.max(0.5, l), piano: Math.max(0.7, l + 0.5), voice: Math.max(0.16, l), lead: Math.max(0.12, l), brass: Math.max(0.2, l), spiccato: 0.26, strings: Math.max(0.5, l + 0.25) }[v];
  return once([v, m, tail, h].join(), () => ({ pluck: () => I.pluck(m, tail, 0.5 + h * 0.6), guitar: () => I.guitar(m, tail, 0.3 + h * 0.5), marimba: () => I.marimba(m, tail), bell: () => I.bell(m, tail), glass: () => I.glass(m, tail), rhodes: () => I.rhodes(m, tail, h), piano: () => I.piano(m, tail, 0.5 + h * 0.35), voice: () => I.voice(m, tail, m % 3 ? "o" : "u", m % 2 ? "a" : "e"), lead: () => I.lead(m, tail, h), brass: () => I.brass([m], tail, h), spiccato: () => I.spiccato(m, h), strings: () => I.strings([m, m + 12], tail, h) })[v]());
}
const LOUD: Record<Voice, number> = { pluck: 0.62, guitar: 0.62, marimba: 0.62, bell: 0.3, glass: 0.36, rhodes: 0.56, piano: 0.42, voice: 0.6, lead: 0.5, brass: 0.62, spiccato: 0.7, strings: 0.6 };
const HARD: Record<string, number> = { x: 1, o: 0.62, "-": 0.34 };

export function music(d: Desk, film: Film, s: Shape & { hit: number }, g0: number) {
  const S = BOOK[s.id], { beat, bar, key, seed } = s, six = beat / 4, g = g0 * LEVEL[s.id], n = d.band.L.length, T = (b: number) => barAt(s, b), /** How long this bar is, for what is held through it. */ long = (b: number) => T(b + 1) - T(b), when = (b: number, st: number) => T(b) + st * six + (st % 2 ? (S.swing ?? 0) * six : 0), nudge = (k: number) => (dice(k + seed % 977) - 0.5) * 0.006;
  const dip = new Float32Array(n).fill(1), hits: number[] = [], drum = (snd: Snd, at: number, o: At) => put(d, d.drums, snd, at, { ...o, g: (o.g ?? 1) * g });
  /** The bar being written now. One cut short stops where the next begins. */ let now = 0; const fits = (st: number) => st * six < T(now + 1) - T(now) - 0.01, steps = (p: string, f: (st: number, hard: number) => void) => { for (let i = 0; i < 16; i++) { if (!fits(i)) break; const h = HARD[p[i % p.length]]; if (h) f(i, h); } };
  /** A chord close to the middle of the keyboard, whatever its root, so chords glide into each other. */
  const chord = (c: number, mid: number, size = 4) => Array.from({ length: size }, (_, i) => { let m = note(S, key, c + i * 2); while (m > mid + 6) m -= 12; while (m < mid - 6) m += 12; return m; }).sort((a, b) => a - b).filter((m, i, l) => !i || m !== l[i - 1]);
  const tune = (b: number, c: number, v: Voice, vol: number, up = 0, o: At = {}) => { for (const [st, deg, len] of S.tune) if (Math.floor(st / 16) === c && fits(st % 16)) put(d, d.top, play(v, note(S, key, deg) + S.tuneAt + up, len * six * (v === "strings" || v === "voice" || v === "lead" || v === "brass" ? 0.96 : 1), st % 8 ? 0.6 : 0.9), when(b, st % 16) + nudge(st + b), { g: g * vol * LOUD[v] * (st % 4 ? 0.86 : 1), room: 0.3 * (S.hall + 0.4), echo: 0.2, ...o }); };
  const kicks = (b: number, p: string, vol = 1) => steps(p, (st, h) => { const t = when(b, st); hits.push(t); drum(once("kick" + S.kick.kind, () => I.kick(S.kick.kind)), t, { g: 0.86 * vol * (0.6 + 0.4 * h) }); });
  const backs = (b: number, vol = 1) => steps(S.back.steps, (st, h) => { const k = S.back.kind, o = { g: S.back.g * vol * h, room: 0.22 + S.hall * 0.4 }, t = when(b, st); if (k === "clap" || k === "both") drum(once("clap" + (b % 2), () => I.claps(b % 2)), t, o); if (k === "snare" || k === "both") drum(once("snare" + s.id, () => I.snare(s.id === "night" || s.id === "rush" ? "fat" : "tight")), t, { ...o, g: o.g * 0.9 }); if (k === "snap") { drum(once("snap", I.snap), t, o); drum(once("brush", () => I.snare("brush")), t, { ...o, g: o.g * 0.5 }); } if (k === "tom") drum(once("tomb" + (st % 3), () => I.tom([38, 43, 36][st % 3], true)), t, { ...o, pan: [-0.3, 0.3, 0][st % 3] }); });
  const hats = (b: number, p: string, open?: string, vol = 1) => { steps(p, (st, h) => drum(once("hat" + (st % 3), () => I.hat(false, st % 3)), when(b, st) + nudge(st), { g: 0.2 * h * vol, pan: 0.18 })); if (open) steps(open, (st, h) => drum(once("open", () => I.hat(true)), when(b, st), { g: 0.2 * h * vol, pan: 0.18, room: 0.06 })); };
  const hands = (b: number, vol = 1) => { const p = S.hand; if (p) steps(p.steps, (st) => { const m = p.notes[(st + b) % p.notes.length], pan = [-0.45, 0.5, 0.1][(st + b) % 3]; drum(once(p.kind + m + (st % 2), () => (p.kind === "conga" ? I.conga(m, st % 2) : p.kind === "block" ? I.block(m) : p.kind === "rim" ? I.rim() : I.tom(m))), when(b, st) + nudge(st * 3), { g: 0.27 * vol * (st % 4 ? 0.75 : 1), pan, room: 0.2, echo: 0.05 }); }); };
  const shake = (b: number, vol = 1) => { if (S.shake) steps(S.shake, (st, h) => drum(once("shake" + (st % 4), () => I.shaker(st % 4)), when(b, st) + nudge(st * 7), { g: 0.27 * h * vol, pan: -0.35 })); };
  const lows = (b: number, c: number, p: [number, number, number][]) => { for (const [st, up, len] of p) { if (!fits(st) && s.bars[b].kind !== "end") continue; let m = note(S, key, c + up) + S.low.at; while (m < 28) m += 12; while (m > 47) m -= 12; const l = Math.round(len * six * 0.95 * 50) / 50; put(d, d.low, once(["bass", S.low.kind, m, l].join(), () => I.bass(m, l, S.low.kind)), when(b, st), { g: g * 0.6 }); } };
  const comps = (b: number, c: number, vol = 1) => { const l = chord(c, 64); steps(S.comp.steps, (st) => l.forEach((m, j) => put(d, d.band, play(S.comp.v, m, S.comp.len * beat * 0.5, st % 8 ? 0.4 : 0.75), when(b, st) + j * (S.comp.v === "guitar" ? 0.011 : 0.004) + nudge(st + j), { g: g * S.comp.g * vol * LOUD[S.comp.v] * 0.8, pan: (j / (l.length - 1) - 0.5) * 0.6, room: 0.16 }))); };
  const arps = (b: number, c: number, vol = 1, open = 0.6) => { const a = S.arp; if (!a) return; const l = chord(c, 66 + (a.up ?? 0)); let k = 0; steps(a.steps, (st) => { const j = [0, 2, 1, 3, 2, 0, 3, 1][k++ % 8] % l.length; put(d, d.band, play(a.v, l[j], 0.4, st % 4 ? open * 0.7 : open), when(b, st) + nudge(st * 5), { g: g * a.g * vol * LOUD[a.v] * (st % 4 ? 0.8 : 1.05), pan: st % 2 ? 0.55 : -0.55, room: 0.18, echo: 0.16 }); }); };
  const pads = (b: number, c: number, len: number, vol = 1, bright = 0.7, at = T(b)) => { const l = chord(c, S.pad === "saws" ? 62 : 60, 4), q = Math.round(bright * 4) / 4, t = Math.round(len * 1.08 * 100) / 100, snd = once(["pad", S.pad, l.join("-"), t, q].join(), () => (S.pad === "saws" ? I.saws(l, { len: t, n: 6, cents: 17, spread: 1, atk: 0.09, dec: 1, sus: 0.9, rel: 0.25, q: 0.7, cut: () => 700 + 5200 * q }) : S.pad === "choir" ? I.layer([I.choir(l, t), 0.7], [I.strings(l, t, q * 0.6), 0.5]) : S.pad === "rhodes" ? I.layer(...l.map((m) => [I.rhodes(m, t, 0.35), 0.3] as [Snd, number])) : I.strings(l, t, q))); put(d, d.band, snd, at, { g: g * 0.56 * vol, room: 0.2 + S.hall * 0.3 }); };
  const fill = (b: number, big = false) => { for (let i = 0; i < 6; i++) { const st = 10 + i; if (!fits(st)) break; const m = [52, 50, 47, 45, 43, 40][i]; if (S.kick.kind === "soft") { if (i % 2) drum(once("brush", () => I.snare("brush")), when(b, st), { g: 0.2 + i * 0.05, room: 0.2 }); } else if (big || i > 1) drum(once("tom" + m, () => I.tom(m)), when(b, st), { g: 0.3 + i * 0.05, pan: -0.5 + i * 0.2, room: 0.25 }); } };
  const lift = (at: number, len = bar) => drum(once("back" + len.toFixed(2), () => { const c = I.crash(), k = Math.round(len * SR), r = { L: c.L.slice(0, k), R: c.R.slice(0, k) }; return I.backwards(r); }), at - len, { g: 0.26 });
  /** Small surprises, a different one every four bars. */
  const candy = (b: number, c: number, k: number) => { if (!fits(15)) return; const l = chord(c, 78, 5), kind = Math.floor(dice(k * 31 + seed % 389) * 5), t = when(b, 8);
    if (kind === 0) for (let i = 0; i < 8; i++) put(d, d.top, play("glass", l[i % l.length] + 12 * Math.floor(i / l.length), 0.5, 0.5), t + i * six * 0.5, { g: g * 0.14 * (0.6 + i / 16), pan: i % 2 ? 0.7 : -0.7, room: 0.5, echo: 0.3 });
    else if (kind === 1) [0, 3, 6].forEach((x, i) => put(d, d.top, play("voice", l[(i * 2) % l.length] - 12, six * 1.6, 0.5), t + x * six, { g: g * 0.2, pan: [-0.6, 0.6, 0][i], room: 0.4, echo: 0.5 }));
    else if (kind === 2) put(d, d.top, once("rb" + l[0], () => I.backwards(I.bell(l[0], 1.2))), T(b + 1) - 1.2, { g: g * 0.24, room: 0.5, pan: 0.3 });
    else if (kind === 3) for (let i = 0; i < 6; i++) drum(once("block" + (84 + i * 2), () => I.block(84 + i * 2)), t + 4 * six + (i * beat) / 3 / 2, { g: 0.17, pan: 0.6 - i * 0.24, room: 0.3, echo: 0.25 });
    else { put(d, d.top, play("guitar", l[1], 1.2, 1), t, { g: g * 0.22, pan: -0.6, room: 0.3, echo: 0.45 }); put(d, d.top, play("guitar", l[3 % l.length], 1.2, 1), t + 2 * six, { g: g * 0.2, pan: 0.6, room: 0.3, echo: 0.45 }); } };
  if (s.from > 0.05) { pads(0, chordAt(s, 0), s.from, 0.6, 0.25, 0); if (s.from > beat) lift(s.from, s.from); drum(once("boom", I.boom), 0, { g: 0.32 }); }
  s.bars.forEach((x, b) => {
    now = b; const len = b === s.end ? bar : long(b);
    const c = chordAt(s, b), q = x.i % 4, last = x.i === x.n - 1, next = s.bars[b + 1]?.kind;
    if (x.kind === "end") {
      const at = T(b); drum(once("boom", I.boom), at, { g: 0.6, room: 0.2 }); drum(once("crash", I.crash), at, { g: 0.3, room: 0.2 }); hits.push(at); /* The last chord rings for as long as the last picture stays. */ const ring = Math.max(2.4 * beat + 1.4, Math.min(6, d.top.L.length / SR - at - 0.1)); pads(b, c, ring, 1, 0.75); lows(b, c, [[0, 0, Math.max(14, Math.round((ring * 0.7) / six))]]); const l = chord(c, 66, 3);
      l.forEach((m, j) => { put(d, d.top, play(S.sing[0] === "voice" ? "piano" : S.sing[0], m + 12, 2, 0.75), at + j * 0.012, { g: g * 0.42, room: 0.5, echo: 0.2 }); put(d, d.top, play("glass", m + 24, 1.4, 0.6), at + beat * (1 + j * 0.5), { g: g * 0.15, pan: j - 1, room: 0.7, echo: 0.4 }); }); return;
    }
    if (x.kind === "intro") { const w = Math.min(2, x.i); pads(b, c, len, 0.75 + w * 0.15, 0.25 + w * 0.25); tune(b, q, S.soft, 0.62 + 0.1 * w, 0, { room: 0.45 }); if (x.i) { hats(b, S.hat.verse, undefined, 0.6); shake(b, 0.7); } if (last) { fill(b); lift(T(b + 1)); } if (!b && s.from <= 0.05) drum(once("boom", I.boom), 0, { g: 0.32 }); return; }
    if (x.kind === "break") {
      // Everything steps back, climbs, and stops for a breath before the drop.
      const rise = Math.min(4, x.n), first = x.i === x.n - rise, len2 = T(b + rise) - T(b), half = last; pads(b, c, len, 0.8, Math.min(1, 0.5 + 0.25 * x.i)); tune(b, (q + 2) % 4, S.soft, 0.6, 0, { room: 0.5, echo: 0.4 });
      if (first) { const l = chord(c, 66, 3), t = len2 - beat * 0.5; put(d, d.fx, once(["climb", l.join("-"), t.toFixed(2)].join(), () => I.climb(l, t)), T(b), { g: g * 0.42, room: 0.2 }); put(d, d.fx, once("sweep" + t.toFixed(2), () => I.sweep(t)), T(b), { g: g * 0.5 }); }
      for (let st = 0; st < (half ? 14 : 16) && fits(st); st++) if (half ? st < 8 ? st % 2 === 0 : true : st % 4 === 0) drum(once("roll", () => I.snare(S.kick.kind === "soft" ? "brush" : "tight")), when(b, st), { g: (half ? 0.2 + st * 0.021 : 0.15) * (S.kick.kind === "soft" ? 0.6 : 1), room: 0.25 }); if (half) lift(T(b + 1), bar * 0.9); return;
    }
    const full = x.kind === "chorus" || x.kind === "drop", drop = x.kind === "drop", bridge = x.kind === "bridge";
    if (!x.i) { if (full) { drum(once("crash", I.crash), T(b), { g: drop ? 0.36 : 0.27, room: 0.15 }); } if (drop && (b === s.peak || s.bars[b - 1]?.kind === "break")) drum(once("boom", I.boom), T(b), { g: 0.62, room: 0.15 }); else if (full || bridge) drum(once("fall", () => I.sweep(1.6, false, 6000)), T(b), { g: 0.16 }); }
    // The last bar before a change leaves out its second half, so that the change is felt.
    const cutKick = last && next && next !== x.kind && next !== "break";
    if (!bridge || q > 1) kicks(b, cutKick ? (full ? S.kick.full : S.kick.verse).slice(0, 10) + "......" : full ? S.kick.full : S.kick.verse, bridge ? 0.7 : 1); if (full || (x.kind === "verse" && x.i > 0)) backs(b, full ? 1 : 0.62); hats(b, full ? S.hat.full : S.hat.verse, full ? S.hat.open : undefined, bridge ? 0.6 : 1); if (full || bridge || q > 1) hands(b, full ? 1 : 0.8); if (full || q > 1) shake(b); if (drop && x.i > 3) for (const st of [0, 4, 8, 12]) drum(once("ride", I.ride), when(b, st), { g: 0.14, pan: -0.25 });
    lows(b, c, full ? S.low.full : S.low.verse); pads(b, c, len, drop ? 1.35 : full ? 0.9 : bridge ? 1.05 : 0.7, drop ? 1 : full ? 0.75 : 0.5); if (!bridge) comps(b, c, drop ? 1.45 : full ? 1.1 : 0.85); arps(b, c, drop ? 1.4 : bridge ? 1.15 : 0.85, full ? 0.75 : 0.5);
    if (full) { S.sing.forEach((v, j) => tune(b, q, v, (j ? 0.66 : 1) * (drop ? 1.12 : 0.88), v === "glass" ? 12 : 0)); if (drop) { S.join.forEach((v, j) => tune(b, q, v, (x.i > 3 ? 0.62 : 0.5) * (j ? 0.75 : 1), v === "bell" || v === "glass" ? 12 : v === "strings" || v === "brass" ? -12 : 0, { pan: j ? (j % 2 ? 0.25 : -0.25) : 0 })); if (S.pad !== "choir" && x.i > 3) { const l = chord(c, 72, 3), t = Math.round(bar * 100) / 100; put(d, d.band, once(["choir", l.join("-"), t].join(), () => I.choir(l, t)), T(b), { g: g * 0.3, room: 0.4 }); } } }
    // Verses answer the tune instead of singing it: only its last bar, on the quiet instrument.
    else if (x.kind === "verse") { if (q === 3 || (x.n < 4 && last)) tune(b, 3, S.soft, 0.6, 0, { echo: 0.35 }); } else { const l = chord(c, 74, 3), m = l[2 - (x.i % 3)] ?? l[0], t = Math.round(bar * 0.98 * 100) / 100; put(d, d.top, once(["long", m, t].join(), () => I.voice(m, t, "u", "o", 0.2)), T(b), { g: g * 0.3, room: 0.6, echo: 0.2 }); }
    if (q === 3 || (last && x.n > 1)) { candy(b, c, b); if (!last) { if (full) fill(b); } else { fill(b, true); lift(T(b + 1)); } }
  });
  // The kick makes room for itself: everything held steps back when it lands and breathes in again.
  for (const h of hits) { const a = Math.round((h - 0.004) * SR), k = Math.round(Math.min(beat * 0.85, 0.42) * SR); for (let i = Math.max(0, -a); i < k && a + i < n; i++) { const v = S.pump + (1 - S.pump) * (i / k) ** 1.5; if (v < dip[a + i]) dip[a + i] = v; } }
  for (let i = 1; i < n; i++) if (dip[i] < dip[i - 1] - 0.012) dip[i] = dip[i - 1] - 0.012;
  for (let i = 0; i < n; i++) { const x = dip[i], y = 0.5 + 0.5 * x; d.band.L[i] *= x; d.band.R[i] *= x; d.low.L[i] *= x; d.low.R[i] *= x; d.top.L[i] *= y; d.top.R[i] *= y; }
}

/** Hit, Stop and Swell. They work the same on Rollo's own band and on a finished song. */
export function strike(d: Desk, film: Film, list: { kind: string; t: number }[], beat: number, g0: number) {
  const n = d.band.L.length, drum = (snd: Snd, at: number, o: At) => put(d, d.drums, snd, at, { ...o, g: (o.g ?? 1) * g0 });
  for (const m of list) if (m.kind === "stop") {
    const a = Math.round((m.t - 0.004) * SR), len = Math.round(beat * 2 * SR), out = SR * 0.02, back = SR * 0.012;
    for (const b of [d.drums, d.low, d.band, d.top, d.fx, d.room, d.echo]) for (let i = Math.max(0, -a); i < len && a + i < n; i++) { const g = Math.max(0, 1 - i / out, 1 - (len - i) / back); b.L[a + i] *= g; b.R[a + i] *= g; }
  }
  for (const m of list) {
    if (m.kind === "hit") { drum(once("boom", I.boom), m.t, { g: 0.62, room: 0.2 }); drum(once("crash", I.crash), m.t, { g: 0.36, room: 0.2 }); drum(once("tomhit", () => I.tom(40, true)), m.t, { g: 0.5, room: 0.25 }); }
    if (m.kind === "swell") { const len = Math.min(m.t, beat * 4), key = len.toFixed(2); if (len < 0.2) continue; drum(once("back" + key, () => { const c = I.crash(), k = Math.round(len * SR); return I.backwards({ L: c.L.slice(0, k), R: c.R.slice(0, k) }); }), m.t - len, { g: 0.42 }); drum(once("sweep" + key, () => I.sweep(len)), m.t - len, { g: 0.5 }); }
  }
}
