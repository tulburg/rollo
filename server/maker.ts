/** The music maker: ACE Music V1 Flash, running on this Mac. Rollo asks before getting it, starts it when a song is wanted, and stops it when nobody needs it. */
import { existsSync, mkdirSync, rmSync, statfsSync } from "node:fs";
import { createServer } from "node:net";
import { join } from "node:path";
import { scoreOf } from "../engine/score.ts";
import { cutKey, shape, wordsOf } from "../engine/songs.ts";
import { renderSound } from "../engine/sound.ts";
import { layout } from "../engine/timeline.ts";
import { uid, type Film, type Take } from "../shared/types.ts";
import { fit, lands, speed, worth, type Fit, type Stereo } from "./fit.ts";
import { decode } from "./render.ts";
import { assetPath, DATA, run } from "./store.ts";

const HOME = process.env.ROLLO_MUSIC_DIR ?? join(DATA, "music"), BIN = join(HOME, "bin/acemusic"), READY = join(HOME, "ready.json"), MODELS = join(HOME, "models"), RUNTIME = join(HOME, "runtime"), SONGS = join(HOME, "songs");
/** One known version, checked against its fingerprint before it is ever run. */
const FROM = "https://github.com/ACE-Music/ACE-Music-V1-Flash/releases/download/v0.4.3/acemusic-darwin-arm64.tar.gz", SHA = "a46b3ac190ee95e6fbea0603e7ae47f4f08344db8052eceeb89419b521c96622", SIZE = 11.8e9;
export const TAKES = 3, LINKS = { site: "https://acemusic.ai", license: "https://github.com/ACE-Music/ACE-Music-V1-Flash/blob/main/LICENSE" };
type Making = { film: string; state: "working" | "done" | "failed" | "stopped"; take: number; of: number; say: string; /** Seconds. */ left: number; takes: Take[]; best?: string; error?: string };
type Getting = { state: "working" | "failed"; done: number; /** Seconds, once there is a pace to go by. */ left?: number; say: string; error?: string };
let making: (Making & { stop: () => void }) | null = null, getting: (Getting & { stop: () => void }) | null = null;

const env = (p?: number) => ({ ...process.env, ACEMUSIC_RUNTIME_DIR: RUNTIME, /* Names the one Rollo started, never another that may be running. */ ...(p ? { ACEMUSIC_HOST: `127.0.0.1:${p}` } : {}) }), able = process.platform === "darwin" && process.arch === "arm64";
export const here = () => existsSync(READY) && existsSync(BIN);
const free = () => { mkdirSync(DATA, { recursive: true }); const s = statfsSync(DATA); return s.bavail * s.bsize; };
export const music = () => ({ able, here: here(), size: SIZE, free: free(), getting: getting && { state: getting.state, done: getting.done, left: getting.left, say: getting.say, error: getting.error }, making: making && { film: making.film, state: making.state, take: making.take, of: making.of, say: making.say, left: Math.round(making.left), takes: making.takes, best: making.best, error: making.error } });

/* ───────────── Getting it ───────────── */
const weight = async () => { const r = await run(["du", "-sk", HOME]); return Number(new TextDecoder().decode(r.out).split(/\s/)[0] || 0) * 1024; };
/** Only ever called after the person said yes to the size, the place and the license. */
export function get() {
  if (getting?.state === "working" || here()) return; if (!able) throw new Error("The music maker needs a Mac with an Apple chip."); if (free() < SIZE * 1.15) throw new Error("There is not enough free space for the music maker. It needs 14 GB.");
  const procs = new Set<Bun.Subprocess>(), g: NonNullable<typeof getting> = (getting = { state: "working", done: 0, say: "Starting", stop: () => { stopped = true; for (const p of procs) p.kill(); } }); let stopped = false;
  const go = async (cmd: string[]) => { const p = Bun.spawn(cmd, { env: env(), stdout: "ignore", stderr: "pipe" }); procs.add(p); const e = await new Response(p.stderr).text(), code = await p.exited; procs.delete(p); if (stopped) throw new Error("stopped"); if (code) throw new Error(e.trim().split("\n").at(-1)?.slice(0, 200) || "The download stopped. Check the connection, then try again."); };
  let from: { w: number; t: number } | undefined; const watch = setInterval(async () => { const w = await weight(), t = Date.now(); from ??= { w, t }; g.done = Math.min(0.99, w / SIZE); const s = (t - from.t) / 1000; if (s > 8 && w > from.w) g.left = Math.round((Math.max(0, SIZE - w) / (w - from.w)) * s); }, 1500);
  (async () => {
    mkdirSync(join(HOME, "bin"), { recursive: true }); const tar = join(HOME, "bin/acemusic.tar.gz"); g.say = "Downloading";
    if (!existsSync(BIN)) { await go(["curl", "-fsSL", "--retry", "3", "-o", tar, FROM]); const sum = new Bun.CryptoHasher("sha256").update(await Bun.file(tar).arrayBuffer()).digest("hex"); if (sum !== SHA) { rmSync(tar, { force: true }); throw new Error("The download is not the file it should be, so it was deleted. Try again."); } await go(["tar", "xzf", tar, "-C", join(HOME, "bin"), "acemusic"]); rmSync(tar, { force: true }); }
    // What is already here is kept, so a download that was stopped goes on where it was.
    await Promise.all([go([BIN, "setup", "--quiet", "--models", MODELS]), go([BIN, "download", "--quiet", "--models", MODELS])]); await Bun.write(READY, JSON.stringify({ version: "0.4.3" })); getting = null;
  })().catch((e) => { for (const p of procs) p.kill(); if (stopped) getting = null; else { g.state = "failed"; g.error = String(e?.message ?? e); } }).finally(() => clearInterval(watch));
}
export function stopGetting() { getting?.stop(); getting = null; }

/* ───────────── Running it ───────────── */
let port = 0, starting: Promise<void> | undefined, rest: Timer | undefined;
const at = (p: string) => `http://127.0.0.1:${port}/api/${p}`, awake = async () => !!port && (await fetch(at("sessions"), { signal: AbortSignal.timeout(3000) }).then((r) => r.ok, () => false));
const anyPort = () => new Promise<number>((ok, no) => { const s = createServer(); s.once("error", no); s.listen(0, "127.0.0.1", () => { const p = (s.address() as any).port; s.close(() => ok(p)); }); });
async function wake() {
  clearTimeout(rest); if (await awake()) return; return (starting ??= (async () => {
    mkdirSync(SONGS, { recursive: true }); port = await anyPort();
    const r = await (async () => { const p = Bun.spawn([BIN, "service", "start", "--quiet", "--models", MODELS, "--out", SONGS, "--port", String(port)], { env: env(), stdout: "ignore", stderr: "pipe" }); const e = await new Response(p.stderr).text(); return { ok: (await p.exited) === 0, e }; })();
    if (!r.ok) { const e = r.e.trim().split("\n").at(-1) ?? ""; port = 0; throw new Error("The music maker did not start. " + e.slice(0, 160)); }
    // It holds many gigabytes of memory, so it never outlives Rollo, however Rollo ends.
    Bun.spawn(["sh", "-c", 'while kill -0 "$1" 2>/dev/null; do sleep 2; done; "$2" service stop', "rollo-music", String(process.pid), BIN], { env: env(port), stdout: "ignore", stderr: "ignore", stdin: "ignore" }).unref();
  })().finally(() => { starting = undefined; }));
}
async function sleep() { clearTimeout(rest); if (!port) return; const p = port; port = 0; await Bun.spawn([BIN, "service", "stop"], { env: env(p), stdout: "ignore", stderr: "ignore" }).exited; }
/** Kept warm for a few minutes, because the next song is often wanted right after the first. */
const doze = () => { clearTimeout(rest); rest = setTimeout(() => void sleep(), 240_000); rest.unref?.(); };

/* ───────────── Making a song ───────────── */
/** Seconds of work for one second of music, learned from the last song. */
let pace = 1.25;
/** How loud a song feels: its busy parts, with the deepest bass counting less. */
function loud(s: Stereo) { const B = 17640, l: number[] = [], k = 1 - Math.exp((-2 * Math.PI * 90) / 44100); let a = 0, b = 0; for (let i = 0; i + B < s.L.length; i += B) { let e = 0; for (let j = i; j < i + B; j++) { a += (s.L[j] - a) * k; b += (s.R[j] - b) * k; e += (s.L[j] - a) ** 2 + (s.R[j] - b) ** 2; } l.push(e / B); } const top = Math.max(...l, 1e-9), busy = l.filter((e) => e > top * 0.06); return Math.sqrt(busy.reduce((x, y) => x + y, 0) / Math.max(1, busy.length)); }
async function flac(song: Stereo, to: string) { const n = song.L.length, x = new Float32Array(n * 2); for (let i = 0; i < n; i++) { x[2 * i] = song.L[i]; x[2 * i + 1] = song.R[i]; } const raw = to + ".f32"; await Bun.write(raw, x.buffer as ArrayBuffer); const r = await run(["ffmpeg", "-y", "-v", "error", "-f", "f32le", "-ar", "44100", "-ac", "2", "-i", raw, "-sample_fmt", "s16", to]); rmSync(raw, { force: true }); if (!r.ok) throw new Error("The song could not be saved."); }

/** What the model is asked for: the directions as sections, in the film's tempo and key. */
export function order(film: Film, seed: number) {
  const s = scoreOf(film); if (!s) throw new Error("Choose a music style first."); /* A little more than the film needs, so there is something to choose from. */ const duration = Math.max(30, Math.ceil(s.duration + 4));
  return { caption: s.caption, lyrics: s.parts, duration, bpm: s.bpm, keyscale: s.key, abc: true, seed };
}
/** A raw song, cut to the film. */
export async function settle(film: Film, wav: string): Promise<Fit | null> {
  const s = shape(film)!, sp = speed(await decode(wav), s.beat), to = wav + ".even.wav"; if (!(sp.rate > 0.9 && sp.rate < 1.1)) return null;
  const r = await run(["ffmpeg", "-y", "-v", "error", "-i", wav, "-af", `atempo=${sp.rate}`, "-c:a", "pcm_f32le", to]); if (!r.ok) throw new Error("The song could not be read."); const even = await decode(to); rmSync(to, { force: true });
  return fit(even, { beat: s.beat, drop: s.peak > 0 ? s.from + s.peak * s.bar : 0, hit: s.hit, total: layout(film).total });
}
export function make(film: Film) {
  if (!here()) throw new Error("The music maker is not on this Mac yet."); if (making?.state === "working") throw new Error("A song is being made already."); const s = shape(film); if (!s) throw new Error("Choose a music style first.");
  let stopped = false, session = ""; const long = order(film, 0).duration, one = () => long * pace + 6, m: NonNullable<typeof making> = (making = { film: film.id, state: "working", take: 1, of: TAKES, say: "Waking the music maker", left: one() * TAKES + 60, takes: [], stop: () => { stopped = true; m.state = "stopped"; if (session) void fetch(at(`sessions/${session}/stop`), { method: "POST" }).catch(() => {}); } });
  const check = () => { if (stopped) throw new Error("stopped"); }, tick = setInterval(() => { m.left = Math.max(5, m.left - 1); }, 1000);
  (async () => {
    // How loud Rollo's own band is, so that changing between the two never changes the volume.
    const plain: Film = { ...film, sound: { ...film.sound, effects: false, musicVolume: 0.6, take: undefined } }, level = loud(renderSound(plain)); await wake(); check();
    const seed = Math.floor(Math.random() * 1e6), all: { take: Take; worth: number; lands: boolean }[] = [];
    for (let i = 0; i < TAKES; i++) {
      m.take = i + 1; m.say = `Making take ${i + 1} of ${TAKES}`; m.left = one() * (TAKES - i); const t0 = performance.now();
      const r = await fetch(at("sessions"), { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(order(film, seed + i)) }), j = (await r.json()) as any; if (!r.ok) throw new Error("The music maker said no: " + String(j?.error ?? j?.detail ?? r.status).slice(0, 200)); session = j.id;
      let state = "", lost = 0, why = ""; for (;;) { await Bun.sleep(1000); check(); try { const q = (await (await fetch(at("sessions/" + session))).json()) as any; state = q.status; why = String(q.error ?? ""); lost = 0; } catch (e) { if (++lost > 10) throw new Error("The music maker stopped. Try again."); continue; } if (!["running", "queued", "created", "paused"].includes(state)) break; if (performance.now() - t0 > (long * 8 + 120) * 1000) throw new Error("The music maker took too long. Try again."); }
      pace = Math.max(0.3, Math.min(6, ((performance.now() - t0) / 1000 - 3) / long)); if (state !== "complete") { console.error("take:", state, why); continue; }
      const tmp = join(SONGS, `take-${session}.wav`), w = await fetch(at(`sessions/${session}/wav`)); await Bun.write(tmp, await w.arrayBuffer()); const f = await settle(film, tmp).catch((e) => (console.error("fit:", e?.message), null)); if (process.env.ROLLO_KEEP_RAW) await Bun.write(join(process.env.ROLLO_KEEP_RAW, `${film.id}-${i + 1}.wav`), Bun.file(tmp)); rmSync(tmp, { force: true }); void fetch(at("sessions/" + session), { method: "DELETE" }).catch(() => {}); session = ""; check();
      if (!f) continue; const id = uid("k"), take: Take = { id, file: `song-${id}.flac`, cut: cutKey(film), words: wordsOf(film), drop: +f.drop.toFixed(3), hit: +f.hit.toFixed(3) }; console.log("take", i + 1, JSON.stringify({ ...f, song: undefined, lands: lands(f), worth: worth(f) }, (_, v) => (typeof v === "number" ? +v.toFixed(3) : v))); if (!lands(f)) continue;
      // As loud as the sketch, measured the way it is going to be played.
      let peak = 0; for (const c of [f.song.L, f.song.R]) for (const v of c) peak = Math.max(peak, Math.abs(v)); const up = 0.97 / Math.max(0.05, peak), as = { ...plain, sound: { ...plain.sound, takes: [take], take: id } }, scale = (g: number) => ({ L: f.song.L.map((v) => v * g), R: f.song.R.map((v) => v * g) }), g = Math.min(up * 1.5, up * (level / Math.max(1e-6, loud(renderSound(as, scale(up))))));
      mkdirSync(join(assetPath(film.id, "x"), ".."), { recursive: true }); await flac(scale(g), assetPath(film.id, take.file)); all.push({ take, worth: worth(f), lands: true }); m.takes = all.map((x) => x.take);
    }
    if (!all.length) throw new Error("None of the takes had its drop and last hit on your cuts. Try again, or move the drop."); m.best = [...all].sort((a, b) => b.worth - a.worth)[0].take.id; m.state = "done";
  })().catch((e) => { if (!stopped) { m.state = "failed"; m.error = String(e?.message ?? e); } }).finally(() => { clearInterval(tick); doze(); });
}
export const stopMaking = () => making?.stop();
/** The app has the answer, so it is not told again. */
export function heard() { if (making && making.state !== "working") making = null; if (getting?.state === "failed") getting = null; }
