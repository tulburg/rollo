/** The clock. Playback follows the sound card, so picture and sound cannot drift apart. */
import { useSyncExternalStore } from "react";
import type { Film } from "../shared/types.ts";
import { fileOf } from "../engine/songs.ts";
import { layout } from "../engine/timeline.ts";
import { get, toast } from "./store.ts";

let t = 0, playing = false, raf = 0, startT = 0, startC = 0, loop: [number, number] | null = null, ctx: AudioContext | undefined, node: AudioBufferSourceNode | undefined, gain: GainNode | undefined, buf: AudioBuffer | undefined;
const subs = new Set<() => void>(), pinged = () => subs.forEach((f) => f());
export const total = () => (get().film ? layout(get().film!).total : 0);
export const now = () => t;
export const getLoop = () => loop;
export const isPlaying = () => playing;
export const useTime = () => useSyncExternalStore((c) => (subs.add(c), () => subs.delete(c)), () => t);
export const usePlaying = () => useSyncExternalStore((c) => (subs.add(c), () => subs.delete(c)), () => playing);
export const useLoop = () => useSyncExternalStore((c) => (subs.add(c), () => subs.delete(c)), () => loop);
export const onTick = (f: () => void) => (subs.add(f), () => void subs.delete(f));

/** What is being heard now. The sound card plays a little behind the clock, most of all over Bluetooth. */
const late = () => { const v = ctx?.outputLatency || ctx?.baseLatency || 0; return Number.isFinite(v) ? Math.min(0.5, v) : 0; };
const clock = () => (ctx && ctx.state === "running" ? ctx.currentTime : performance.now() / 1000);
let clockKind = "", lastBeat = 0, slow = 0, skipped = false;
export const useSkipped = () => useSyncExternalStore((c) => (subs.add(c), () => subs.delete(c)), () => skipped);
/** For checking that sound is really playing: the loudest it has been in the last moment. */
let ear: AnalyserNode | undefined;
(globalThis as any).rolloSound = () => { const d = new Float32Array(2048); ear?.getFloatTimeDomainData(d); return { state: ctx?.state ?? "none", ready: !!buf, playing, t, late: late(), peak: Math.max(...d.map(Math.abs)) }; };
function sound() { hush(); if (!ctx || !buf || ctx.state !== "running" || t >= buf.duration) return; node = ctx.createBufferSource(); node.buffer = buf; gain = ctx.createGain(); gain.gain.setValueAtTime(0, ctx.currentTime); gain.gain.linearRampToValueAtTime(1, ctx.currentTime + 0.012); if (!ear || ear.context !== ctx) { ear = ctx.createAnalyser(); ear.connect(ctx.destination); } node.connect(gain).connect(ear); node.start(0, Math.min(t, buf.duration)); }
function hush() { if (!node || !gain || !ctx) return; const n = node; gain.gain.cancelScheduledValues(ctx.currentTime); gain.gain.setTargetAtTime(0, ctx.currentTime, 0.008); setTimeout(() => { try { n.stop(); } catch {} }, 60); node = undefined; }
function anchor() { startT = t; startC = clock(); clockKind = ctx?.state === "running" ? "a" : "p"; }
function frame() {
  if (!playing) return;
  if (clockKind !== (ctx?.state === "running" ? "a" : "p")) { anchor(); sound(); }
  let n = Math.max(startT, startT + clock() - startC - (clockKind === "a" ? late() : 0)); const beat = performance.now(); if (lastBeat && beat - lastBeat > 55) slow++; if (slow === 4) { skipped = true; } lastBeat = beat; const end = loop ? loop[1] : total(), from = loop ? loop[0] : 0;
  if (n >= end) { if (loop) { t = from; anchor(); sound(); n = from; } else { t = end; playing = false; hush(); pinged(); return; } }
  t = n; pinged(); raf = requestAnimationFrame(frame);
}
export function play() {
  if (playing || !total()) return; slow = 0; lastBeat = 0; skipped = false;
  // The system closes or interrupts sound when headphones change or the Mac sleeps. A closed one is replaced; the rest are woken.
  if (ctx?.state === "closed") ctx = undefined; try { ctx ??= new AudioContext({ latencyHint: "interactive" }); if (ctx.state !== "running") void ctx.resume().catch(() => {}); } catch { /* No sound device. The picture still plays. */ }
  if (loop && (t < loop[0] || t >= loop[1])) t = loop[0]; else if (!loop && t >= total() - 0.02) t = 0;
  playing = true; anchor(); sound(); pinged(); cancelAnimationFrame(raf); raf = requestAnimationFrame(frame);
}
export function pause() { if (!playing) return; playing = false; cancelAnimationFrame(raf); hush(); pinged(); }
export const toggle = () => (playing ? pause() : play());
export function seek(x: number) { t = Math.max(0, Math.min(x, total())); if (loop && (t < loop[0] - 0.01 || t > loop[1] + 0.01)) loop = null; if (playing) { anchor(); sound(); } pinged(); }
export function step(frames: number) { pause(); seek(Math.round(t * 60 + frames) / 60); }
export function setLoop(r: [number, number] | null, go = false) { loop = r; if (r && go) { t = r[0]; if (playing) { anchor(); sound(); } else play(); } pinged(); }
export function reset() { pause(); t = 0; loop = null; pinged(); }

/** Starting the sound card takes a moment, so it is done at the first touch and not when Play is pressed. */
const wake = () => { try { ctx ??= new AudioContext({ latencyHint: "interactive" }); if (ctx.state !== "running" && ctx.state !== "closed") void ctx.resume().catch(() => {}); } catch {} };
for (const e of ["pointerdown", "keydown"]) addEventListener(e, wake, { once: true, capture: true });

/* Sound is rendered off the main thread whenever something audible changes. */
let worker: Worker | undefined, seq = 0, timer: Timer | undefined, last = "";
export let peaks: Float32Array | null = null; const waves = new Set<() => void>(); export const onWave = (f: () => void) => (waves.add(f), () => void waves.delete(f));
const files = new Map<string, { L: Float32Array; R: Float32Array }>();
async function music(film: Film) { const f = fileOf(film); if (!f) return; const k = film.id + f; if (!files.has(k)) { const r = await fetch(`/files/${film.id}/${f}`); if (!r.ok) return; const c = new OfflineAudioContext(2, 1, 44100), b = await c.decodeAudioData(await r.arrayBuffer()); /* A song is large. The last three are kept, one for each take. */ if (files.size > 2) files.delete(files.keys().next().value!); files.set(k, { L: b.getChannelData(0).slice(), R: b.getChannelData(Math.min(1, b.numberOfChannels - 1)).slice() }); } return files.get(k); }
export function prepare(film: Film) {
  // Writing the film out to compare it takes a few milliseconds, so it waits until the changes stop. A drag makes one every frame.
  clearTimeout(timer); timer = setTimeout(async () => {
    const key = JSON.stringify([film.id, film.sound, film.format, film.scenes.map((s) => [s.type, s.duration, s.out, s.props])]); if (key === last) return; last = key;
    const id = ++seq, file = await music(film).catch(() => undefined);
    if (!worker) { worker = new Worker(new URL("./sound.worker.ts", import.meta.url), { type: "module" }); worker.onerror = () => { worker = undefined; last = ""; toast("The sound could not be made. Change anything in the film to try again.", { bad: true }); }; }
    worker.onmessage = (e) => { if (e.data.id !== seq) return; const { L, R, peaks: p } = e.data; const b = new AudioBuffer({ length: L.length, numberOfChannels: 2, sampleRate: 44100 }); b.copyToChannel(L, 0); b.copyToChannel(R, 1); buf = b; peaks = p; waves.forEach((f) => f()); if (playing) { anchor(); sound(); } };
    worker.postMessage({ id, film, file });
  }, buf ? 220 : 0);
}
