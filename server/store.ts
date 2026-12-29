import { mkdirSync, readdirSync, existsSync, renameSync, copyFileSync } from "node:fs";
import { homedir } from "node:os";
import { extname, join, basename } from "node:path";
import { uid, type Asset, type Film, type FilmSummary, type Point } from "../shared/types.ts";

export const DATA = process.env.ROLLO_DATA_DIR ?? join(homedir(), "Library/Application Support/Rollo");
export const OUT = process.env.ROLLO_OUTPUT_DIR ?? join(homedir(), "Movies/Rollo");
export const DEV = process.env.ROLLO_PROJECTS_DIR ?? join(homedir(), "Developer");
export const FILMS = join(DATA, "films");
mkdirSync(FILMS, { recursive: true });

const ok = (id: string) => { if (!/^[\w-]+$/.test(id)) throw new Error("Bad film id"); return id; };
export const dir = (id: string) => join(FILMS, ok(id));
export const assetPath = (id: string, file: string) => join(dir(id), "assets", basename(file));
export async function load(id: string): Promise<Film> { const f = JSON.parse(await Bun.file(join(dir(id), "film.json")).text()); /* A joint from early films that no longer exists. */ for (const s of f.scenes ?? []) if (s.out?.type === "morph") s.out = { type: "flow", duration: 0.5 }; /* The first volumes let the music cover the effects. Whoever never touched them gets the new ones. */ if (f.sound && f.sound.musicVolume === 0.7 && f.sound.effectsVolume === 0.8) f.sound = { ...f.sound, musicVolume: 0.6, effectsVolume: 1 }; return f; }
const turn = new Map<string, Promise<unknown>>();
/** Saves of one film happen one after another, in the order they were asked for. */
export function save(film: Film): Promise<Film> { const next = (turn.get(film.id) ?? Promise.resolve()).catch(() => {}).then(() => put(film)); turn.set(film.id, next); return next; }
async function put(film: Film): Promise<Film> {
  mkdirSync(join(dir(film.id), "assets"), { recursive: true });
  if (!/^[\w-]+$/.test(film.id)) throw new Error("Bad film id"); const f = { ...film, updatedAt: Date.now() }, p = join(dir(film.id), "film.json");
  // Written beside the old file and swapped in, so a crash never leaves half a film.
  const tmp = `${p}.${process.pid}.tmp`; await Bun.write(tmp, JSON.stringify(f, null, 2)); renameSync(tmp, p);
  return f;
}
export async function list(): Promise<FilmSummary[]> {
  const res: FilmSummary[] = [];
  for (const id of readdirSync(FILMS)) { try { const f = await load(id); res.push({ id: f.id, name: f.name, format: f.format, updatedAt: f.updatedAt, project: f.project, film: f }); } catch {} }
  return res.sort((a, b) => b.updatedAt - a.updatedAt);
}
/** Deleting moves the folder to Rollo's own trash; nothing is erased. */
export function trash(id: string) { mkdirSync(join(DATA, "trash"), { recursive: true }); renameSync(dir(id), join(DATA, "trash", `${id}-${Date.now()}`)); }

export async function run(cmd: string[]) { const p = Bun.spawn(cmd, { stdout: "pipe", stderr: "pipe" }); const [o, e] = await Promise.all([new Response(p.stdout).arrayBuffer(), new Response(p.stderr).text()]); return { ok: (await p.exited) === 0, out: new Uint8Array(o), err: e }; }

const GW = 48, GH = 32;
/** What a picture is like: size, dark or light, how busy, and where the eye goes. */
export async function look(path: string): Promise<Partial<Asset> & { color?: string; hash?: string }> {
  const pr = await run(["ffprobe", "-v", "error", "-select_streams", "v:0", "-show_entries", "stream=width,height:format=duration", "-of", "json", path]);
  const j = pr.ok ? JSON.parse(new TextDecoder().decode(pr.out)) : {}, w = j.streams?.[0]?.width ?? 0, h = j.streams?.[0]?.height ?? 0, duration = parseFloat(j.format?.duration) || undefined;
  const K = 4, W = GW * K, HH = GH * K, px = (await run(["ffmpeg", "-v", "error", ...(duration && duration > 1 ? ["-ss", String(duration / 3)] : []), "-i", path, "-frames:v", "1", "-vf", `scale=${W}:${HH}`, "-f", "rawvideo", "-pix_fmt", "rgba", "-"])).out;
  if (px.length < W * HH * 4) return { w, h, duration };
  const Y = new Float32Array(W * HH), cell = new Float32Array(GW * GH); let sum = 0, n = 0; const hue: Record<number, [number, number, number, number]> = {};
  for (let i = 0; i < W * HH; i++) { const [r, g, b, a] = [px[i * 4], px[i * 4 + 1], px[i * 4 + 2], px[i * 4 + 3]]; Y[i] = (0.299 * r + 0.587 * g + 0.114 * b) / 255; if (a > 128) { sum += Y[i]; n++; } const mx = Math.max(r, g, b), mn = Math.min(r, g, b), sat = mx ? (mx - mn) / mx : 0; if (a > 128 && sat > 0.4 && mx > 80) { const d = mx - mn, hh = Math.round((mx === r ? ((g - b) / d + 6) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4) * 2) % 12, q = (hue[hh] ??= [0, 0, 0, 0]); const k = sat * sat; q[0] += r * k; q[1] += g * k; q[2] += b * k; q[3] += k; } }
  let busy = 0;
  for (let y = 0; y < HH - 1; y++) for (let x = 0; x < W - 1; x++) { const i = y * W + x, d = Math.min(0.5, Math.abs(Y[i] - Y[i + 1]) + Math.abs(Y[i] - Y[i + W])), mx = Math.max(px[i * 4], px[i * 4 + 1], px[i * 4 + 2]), sat = mx ? (mx - Math.min(px[i * 4], px[i * 4 + 1], px[i * 4 + 2])) / mx : 0; cell[Math.floor(y / K) * GW + Math.floor(x / K)] += d + (mx > 70 ? sat * 0.06 : 0); if (d > 0.05) busy++; }
  // Blur the map over a camera-sized window, prefer the middle, then take separated peaks.
  const score = new Float32Array(GW * GH), R = 5;
  for (let y = 0; y < GH; y++) for (let x = 0; x < GW; x++) { let s = 0; for (let dy = -R; dy <= R; dy++) for (let dx = -R - 2; dx <= R + 2; dx++) { const a = x + dx, b = y + dy; if (a >= 0 && b >= 0 && a < GW && b < GH) s += cell[b * GW + a] / (1 + (dx * dx + dy * dy) / 14); } const ex = Math.abs(x / GW - 0.5) * 2, ey = Math.abs(y / GH - 0.46) * 2; score[y * GW + x] = s * (1 - 0.42 * ex * ex) * (1 - 0.45 * ey * ey); }
  const focus: Point[] = [];
  for (let k = 0; k < 4; k++) { let bi = 0, bv = -1; for (let i = 0; i < score.length; i++) if (score[i] > bv) { bv = score[i]; bi = i; } if (bv <= 0) break; const x = bi % GW, y = Math.floor(bi / GW); focus.push({ x: +((x + 0.5) / GW).toFixed(3), y: +((y + 0.5) / GH).toFixed(3) }); for (let i = 0; i < score.length; i++) { const dx = (i % GW) - x, dy = Math.floor(i / GW) - y; if (dx * dx + dy * dy * 1.6 < 150) score[i] = -1; } }
  // A tiny fingerprint, to tell near-copies of the same screen apart from new ones.
  const tiny: number[] = []; for (let y = 0; y < 8; y++) for (let x = 0; x < 12; x++) { let v = 0; for (let b = 0; b < HH / 8; b++) for (let a = 0; a < W / 12; a++) v += Y[(y * HH / 8 + b) * W + x * W / 12 + a]; tiny.push(v); }
  const mean = tiny.reduce((a, b) => a + b, 0) / tiny.length, hash = tiny.map((v) => (v > mean ? "1" : "0")).join("");
  const top = Object.values(hue).sort((a, b) => b[3] - a[3])[0];
  const color = top && top[3] > W * HH * 0.012 ? "#" + top.slice(0, 3).map((v) => Math.round(v / top[3]).toString(16).padStart(2, "0")).join("") : undefined;
  return { w, h, duration, dark: n ? sum / n < 0.42 : false, detail: +Math.min(1, (busy / (W * HH)) * 3.2).toFixed(3), focus, color, hash };
}

const VID = /\.(mp4|mov|webm|m4v)$/i, AUD = /\.(mp3|wav|m4a|aac|flac|ogg|aiff?)$/i;
export const isAudio = (n: string) => AUD.test(n);
export async function addAsset(filmId: string, from: string, name: string, icon = false): Promise<Asset & { color?: string }> {
  mkdirSync(join(dir(filmId), "assets"), { recursive: true });
  const id = uid("a"), ext = extname(name || from).toLowerCase() || ".png", file = id + ext, to = assetPath(filmId, file);
  if (!existsSync(from)) throw new Error("That file is no longer there.");
  copyFileSync(from, to);
  const l = await look(to);
  if (!l.w && ext === ".svg") { l.w = 512; l.h = 512; }
  return { id, name: basename(name || from).replace(/\.[^.]+$/, ""), file, kind: VID.test(file) ? "video" : "image", w: l.w || 0, h: l.h || 0, duration: VID.test(file) ? l.duration : undefined, dark: l.dark, focus: l.focus, detail: l.detail, ...(icon ? { icon: true } : {}), color: l.color };
}
