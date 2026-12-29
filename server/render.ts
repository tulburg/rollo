import { existsSync, mkdirSync, readdirSync, renameSync, rmSync, statSync } from "node:fs";
import { cpus, tmpdir } from "node:os";
import { join } from "node:path";
import { layout } from "../engine/timeline.ts";
import { fileOf, renderSound, SR, wav } from "../engine/sound.ts";
import { SIZES, uid, type Film } from "../shared/types.ts";
import { Chrome, type Page } from "./chrome.ts";
import { assetPath, OUT, run } from "./store.ts";
import { webp, type Pic } from "./webp.ts";

export type Quality = "draft" | "standard" | "film";
export type ExportOptions = { quality: Quality; scale: 1 | 2; kind: "mp4" | "gif" | "webp"; /** A WebP at half the size of the film, and not two thirds of it. */ small?: boolean; from?: number; to?: number };
export type Job = { id: string; film: string; state: "working" | "done" | "failed" | "stopped"; done: number; total: number; startedAt: number; endedAt?: number; path?: string; error?: string; note: string };
export const jobs = new Map<string, Job & { stop?: () => void }>();

/** What an export left behind when Rollo was closed in the middle of it. */
export function sweep() { if (existsSync(OUT)) for (const f of readdirSync(OUT)) if (/^\.x[a-z0-9]{7}\.(wav|mp4|gif|webp)$/.test(f) && Date.now() - statSync(join(OUT, f)).mtimeMs > 600_000) rmSync(join(OUT, f), { force: true }); }
export async function decode(path: string) { const r = await run(["ffmpeg", "-v", "error", "-i", path, "-f", "f32le", "-ac", "2", "-ar", String(SR), "-"]); if (!r.ok) throw new Error("That music file could not be read."); const f = new Float32Array(r.out.buffer, 0, Math.floor(r.out.byteLength / 4)), n = f.length >> 1, L = new Float32Array(n), R = new Float32Array(n); for (let i = 0; i < n; i++) { L[i] = f[i * 2]; R[i] = f[i * 2 + 1]; } return { L, R }; }

export async function openFrames(base: string, filmId: string, chrome: Chrome, W: number, H: number, scale: number): Promise<Page> {
  const page = await chrome.page(`${base}/render.html?film=${filmId}`, W, H, scale);
  for (let i = 0; i < 300; i++) { if (await page.eval("!!window.rollo").catch(() => false)) break; await Bun.sleep(50); }
  if (!(await page.eval("!!window.rollo").catch(() => false))) throw new Error("The film page did not open. Restart Rollo, then try again.");
  await page.eval("window.rollo.ready()"); return page;
}
/** Writes the soundtrack of a film, or of a stretch of it, as a WAV file. */
export async function writeSound(o: { film: Film; from: number; to: number; out: string }) { const { film, from, to } = o, name = fileOf(film), /* A song whose file is gone is not worth failing an export for. */ file = name && (film.sound.music === "file" || existsSync(assetPath(film.id, name))) ? await decode(assetPath(film.id, name)) : undefined, s = renderSound(film, file); await Bun.write(o.out, wav({ L: s.L.slice(from * SR, to * SR), R: s.R.slice(from * SR, to * SR) })); }
/** One still, for covers and for checking a moment. */
export async function still(base: string, film: Film, t: number, scale = 1): Promise<Buffer> { const [W, H] = SIZES[film.format], c = await Chrome.open(); try { const p = await openFrames(base, film.id, c, W, H, scale); await p.eval(`window.rollo.seek(${t})`); return await p.shot(); } finally { await c.close(); } }

/** Whether this Mac's media chip can take over the encoding. */
let chipOk: Promise<boolean> | undefined;
export const hardware = () => (chipOk ??= (async () => { const r = await run(["ffmpeg", "-v", "error", "-f", "lavfi", "-i", "color=s=640x360:r=30:d=0.1", "-f", "lavfi", "-i", "anullsrc=d=0.1", "-c:v", "h264_videotoolbox", "-q:v", "70", "-c:a", "aac_at", "-f", "null", "-"]); return r.ok; })().catch(() => false));

export function startExport(base: string, film: Film, ask: Partial<ExportOptions>): Job {
  const o: ExportOptions = { ...ask, kind: ask.kind === "gif" || ask.kind === "webp" ? ask.kind : "mp4", quality: ask.quality ?? "film", scale: ask.scale === 2 ? 2 : 1 };
  const [W, H] = SIZES[film.format], { total } = layout(film), fps = o.kind === "gif" ? 20 : o.kind === "webp" ? 24 : o.quality === "draft" ? 30 : 60, sub = o.quality === "film" && o.kind === "mp4" ? 4 : 1, scale = o.kind === "gif" ? 1 : o.kind === "webp" ? (o.small ? 1 / 2 : 2 / 3) : o.scale;
  const from = o.from ?? 0, to = Math.min(o.to ?? total, total), frames = Math.max(1, Math.round((to - from) * fps)), shots = frames * sub;
  const job: Job & { stop?: () => void } = { id: uid("x"), film: film.id, state: "working", done: 0, total: frames, startedAt: Date.now(), note: "Starting" };
  jobs.set(job.id, job);
  let stopped = false; job.stop = () => { stopped = true; };
  (async () => {
    mkdirSync(OUT, { recursive: true });
    const safe = film.name.replace(/[^\w .-]+/g, "").trim() || "Film"; let name = `${safe}.${o.kind}`; for (let i = 2; existsSync(join(OUT, name)); i++) name = `${safe} ${i}.${o.kind}`;
    const path = join(OUT, name), part = join(OUT, `.${job.id}.${o.kind}`), work = join(tmpdir(), "rollo-export-" + job.id), chromes = new Set<Chrome>(), coders = new Set<Bun.Subprocess>(); mkdirSync(work, { recursive: true });
    try {
      const chip = o.kind === "mp4" && (await hardware()), wavFile = join(work, "sound.wav");
      // The sound is made in its own process, so it never holds up the pictures.
      const sound = o.kind === "mp4" ? (async () => { const job = join(work, "sound.json"); await Bun.write(job, JSON.stringify({ film, from, to, out: wavFile })); const self = import.meta.path.includes("$bunfs") ? [process.execPath] : [process.execPath, join(import.meta.dir, "cli.ts")], r = await run([...self, "sound", job]); if (!r.ok) throw new Error("The sound could not be made. " + (r.err.trim().split("\n").pop() ?? "")); })() : Promise.resolve(); sound.catch(() => {});
      const vf = [sub > 1 ? `tmix=frames=${sub},select='eq(mod(n\\,${sub})\\,${sub - 1})',setpts=N/${fps}/TB` : "", "scale=in_range=pc:out_range=tv:out_color_matrix=bt709:flags=bicubic+accurate_rnd+full_chroma_int+full_chroma_inp,format=yuv420p"].filter(Boolean).join(",");
      const code = chip ? ["-c:v", "h264_videotoolbox", "-q:v", o.quality === "draft" ? "62" : "80", "-profile:v", "high", "-allow_sw", "1"] : ["-c:v", "libx264", "-preset", o.quality === "draft" ? "veryfast" : "medium", "-crf", o.quality === "draft" ? "20" : "15", "-profile:v", "high"];
      const enc = o.kind === "gif" ? ["-c:v", "copy", "-f", "mjpeg"] : ["-vf", vf, "-r", String(fps), ...code, "-g", String(fps), "-color_primaries", "bt709", "-color_trc", "bt709", "-colorspace", "bt709", "-color_range", "tv", "-video_track_timescale", "60000"];
      // The film is cut into short pieces. Every renderer takes the next one, draws it and encodes it itself, so nothing waits in a single line.
      const lanes = Math.max(2, Math.min(scale === 2 ? 5 : 8, Math.floor(cpus().length * 0.67))), size = o.kind === "webp" ? fps * 2 : scale === 2 ? fps / 2 : fps, pieces = Math.ceil(frames / size), file = (i: number) => join(work, `${String(i).padStart(5, "0")}.${o.kind === "gif" ? "mjpeg" : "mp4"}`);
      job.note = "Opening the film";
      const open = async () => { const c = await Chrome.open(); chromes.add(c); const p = await openFrames(base, film.id, c, W, H, scale); /* Grain is noise a GIF or WebP cannot compress. */ if (o.kind !== "mp4") await p.eval("window.rollo.film.theme.grain = false"); if (o.kind === "webp") return { c, p, quick: !process.env.ROLLO_SLOW && !!(await p.eval(`window.rollo.small(${scale})`).catch(() => false)) }; return { c, p, quick: quick && !!(await p.eval(`window.rollo.quick(${scale}, ${fps})`).catch(() => false)) }; };
      let next = 0, quick = o.kind === "mp4" && !process.env.ROLLO_SLOW;
      const packed: Pic[][] = [], Q = 0.82;
      const lane = async () => {
        if (next >= pieces) return; let at = await open(); job.note = "Rendering";
        // After a while a Chrome can stop giving pictures. The frame is tried again, then given to a fresh Chrome, and only then given up.
        const swap = async () => { await at.c.close().catch(() => {}); chromes.delete(at.c); at = await open(); };
        const frame = async (t: number) => { if (at.c.tired) await swap(); for (let go = 0; ; go++) try { await at.p.eval(`window.rollo.seek(${t})`); return await at.p.shot(scale === 2 ? { quality: 94 } : {}); } catch (e) { if (stopped || go >= 4) throw e; if (go === 0) { await Bun.sleep(60); continue; } console.error(`export: a renderer stopped (${(e as Error).message}), opening another`); await swap(); } };
        for (let i = next++; i < pieces && !stopped; i = next++) {
          const count = Math.min(frames - i * size, size);
          if (o.kind === "webp") {
            const t0 = from + (i * size) / fps, whole = i % 6 === 0; let got: Pic[] = [];
            for (let go = 0; !stopped; go++) try { if (at.c.tired || go) await swap(); got = [];
              if (at.quick && go < 2) got = await at.p.eval(`window.rollo.pack(${t0}, ${count}, ${fps}, ${whole}, ${Q})`, 180_000);
              else for (let f = whole ? 0 : -1; f < count && !stopped; f++) { const shot = await frame(t0 + f / fps), r = await at.p.eval(`window.rollo.packShot("${shot.toString("base64")}", ${JSON.stringify(f < 0 ? "before" : f === 0 && whole ? "whole" : "")}, ${Q})`); if (r) got.push(r); }
              break; } catch (e) { if (go >= 3) throw e; console.error("export: a piece is made again,", (e as Error).message); }
            packed[i] = got; job.done += count; continue;
          }
          if (quick) {
            for (let go = 0; quick && !stopped; go++) try { if (at.c.tired || go > 1) await swap(); if (!at.quick) throw new Error("not here"); await Bun.write(file(i) + ".h264", Buffer.from(await at.p.eval(`window.rollo.encode(${from + (i * size) / fps}, ${count}, ${fps}, ${sub}, ${scale})`, /* A crowded scene can need half a minute for one second of film. */ 180_000), "base64")); break; } catch (e) { if (go >= 2 || !at.quick) { quick = false; console.error("export: taking pictures one by one,", (e as Error).message); } }
            if (quick) { job.done += count; continue; } return;
          }
          const ff = Bun.spawn(["ffmpeg", "-v", "error", "-y", "-f", "image2pipe", "-c:v", "mjpeg", "-framerate", String(fps * sub), "-i", "-", ...enc, file(i)], { stdin: "pipe", stdout: "ignore", stderr: "pipe" }), err = new Response(ff.stderr).text(); coders.add(ff);
          for (let f = i * size; f < Math.min(frames, (i + 1) * size) && !stopped; f++) {
            const one = (s: number) => frame(from + (f + (s / sub) * 0.55) / fps), put = async (b: Buffer) => { ff.stdin.write(b); await ff.stdin.flush(); }, first = await one(0); await put(first);
            // Where nothing moved between the first and the last look, there is no blur to draw.
            if (sub > 1) { const last = await one(sub - 1), still = first.equals(last); for (let s = 1; s < sub - 1; s++) await put(still ? first : await one(s)); await put(last); } job.done++;
          }
          ff.stdin.end(); if ((await ff.exited) !== 0 && !stopped) throw new Error((await err).trim().split("\n").pop() || "The video could not be written."); coders.delete(ff);
        }
      };
      const began = quick, all = () => Promise.all(Array.from({ length: Math.min(lanes, pieces) }, lane)); await all();
      if (began && !quick && !stopped) { next = 0; job.done = 0; await Promise.all([...chromes].map((c) => c.close().catch(() => {}))); chromes.clear(); await all(); }
      if (stopped) throw new Error("stopped");
      job.note = "Finishing"; await sound; let r: Awaited<ReturnType<typeof run>>;
      if (o.kind === "webp") { await Bun.write(part, new Blob(webp(Math.round(W * scale), Math.round(H * scale), fps, packed.flat()) as BlobPart[])); r = { ok: true } as any; }
      else if (o.kind === "gif") { const mj = join(work, "all.mjpeg"), w = Bun.file(mj).writer(); for (let i = 0; i < pieces; i++) w.write(await Bun.file(file(i)).arrayBuffer()); await w.end(); r = await run(["ffmpeg", "-v", "error", "-y", "-f", "mjpeg", "-framerate", String(fps), "-i", mj, "-filter_complex", "scale='if(gt(iw,ih),840,-2)':'if(gt(iw,ih),-2,840)':flags=lanczos,split[a][b];[a]palettegen=max_colors=160:stats_mode=diff[p];[b][p]paletteuse=dither=bayer:bayer_scale=4:diff_mode=rectangle", "-loop", "0", part]); }
      else {
        const list = join(work, "list.txt"), whole = join(work, "all.h264"); let input = ["-f", "concat", "-safe", "0", "-i", list];
        if (quick) { const w = Bun.file(whole).writer(); for (let i = 0; i < pieces; i++) w.write(await Bun.file(file(i) + ".h264").arrayBuffer()); await w.end(); input = ["-r", String(fps), "-f", "h264", "-i", whole]; } else await Bun.write(list, Array.from({ length: pieces }, (_, i) => `file '${file(i)}'`).join("\n")); r = await run(["ffmpeg", "-v", "error", "-y", ...input, "-i", wavFile, "-map", "0:v", "-map", "1:a", "-c:v", "copy", "-c:a", chip ? "aac_at" : "aac", "-b:a", "256k", "-t", String(frames / fps), "-movflags", "+faststart", part]); }
      if (!r.ok) throw new Error("The video could not be put together."); renameSync(part, path); job.path = path; job.state = "done";
    } catch (e: any) { stopped ||= false; const was = stopped; stopped = true; for (const f of coders) f.kill(); rmSync(part, { force: true }); job.state = was ? "stopped" : "failed"; job.error = was ? undefined : String(e?.message ?? e); }
    finally { job.endedAt = Date.now(); await Promise.all([...chromes].map((c) => c.close().catch(() => {}))); rmSync(work, { recursive: true, force: true }); }
  })();
  return job;
}

export type Strip = { id: string; jpeg: Uint8Array; times: number[]; faults: string[] };
/** Frames of every scene as one picture each, for Claude to watch, with what a ruler finds wrong in them. The film does not have to be saved first. */
export async function strips(base: string, film: Film, o: { count?: number; at?: number[]; width?: number; only?: string[] } = {}): Promise<Strip[]> {
  const [W, H] = SIZES[film.format], { slots } = layout(film), list = slots.filter((s) => !o.only || o.only.includes(s.scene.id)), res: Strip[] = [], n = o.count ?? 9, cols = W >= H ? 3 : 5, scale = (o.width ?? 620) / W, left = [...list], edges = new Map<string, Uint8Array[]>();
  await Promise.all(Array.from({ length: Math.min(2, list.length) }, async () => {
    const c = await Chrome.open(); try {
      const p = await openFrames(base, film.id, c, W, H, scale); await p.eval(`Object.assign(window.rollo.film, ${JSON.stringify({ scenes: film.scenes, theme: film.theme, kit: film.kit ?? null, assets: film.assets })})`);
      for (let s = left.shift(); s; s = left.shift()) {
        const before = slots[s.i - 1]?.overlap ?? 0, a = s.start + before * 0.8, b = s.end - s.overlap, times = o.at ? o.at.map((k) => s!.start + s!.scene.duration * k) : Array.from({ length: n }, (_, i) => a + 0.02 + ((b - a - 0.05) * i) / (n - 1)), parts: Buffer[] = [], faults: string[] = [];
        for (const [i, t] of times.entries()) { await p.eval(`window.rollo.seek(${t})`); parts.push(await p.shot({ quality: 86 })); if (i && i < times.length - 1) faults.push(...((await p.eval("window.rollo.faults()")) as string[]).map((f) => `${(t - s!.start).toFixed(1)}s: ${f}`)); }
        // What a ruler can tell: does each press land on something, and does the scene stand still for long?
        const sc = s.scene, k = sc.duration / (sc.props.made || sc.duration); for (const q of (Array.isArray(sc.props.cues) ? sc.props.cues : []).filter((q: any) => q?.kind === "click" && Number.isFinite(q.t)).slice(0, 8)) { const t = Math.min(q.t * k, sc.duration - 0.01); if (t < before) continue; await p.eval(`window.rollo.seek(${s.start + t})`); const m = await p.eval("window.rollo.pointer()"); if (m) faults.unshift(`${t.toFixed(1)}s: ${m}`); }
        if (!o.at) { await p.eval(`window.rollo.seek(${a + 0.02})`); for (const [x, y] of (await p.eval(`window.rollo.stillness(${sc.props.made || sc.duration})`)) as number[][]) faults.push(`${x.toFixed(1)}s: nothing moves until ${y.toFixed(1)}s`); }
        const d = join(tmpdir(), "rollo-" + uid()); mkdirSync(d, { recursive: true });
        try { await Promise.all(parts.map((x, i) => Bun.write(join(d, `${i}.jpg`), x))); const r = parts.length === 1 ? { out: new Uint8Array(parts[0]) } : await run(["ffmpeg", "-v", "error", "-framerate", "1", "-i", join(d, "%d.jpg"), "-vf", `tile=${cols}x${Math.ceil(parts.length / cols)}:padding=6:color=0x777777`, "-frames:v", "1", "-f", "mjpeg", "-q:v", "3", "-"]); if (parts.length > 1) edges.set(sc.id, await Promise.all([0, parts.length - 1].map(async (i) => (await run(["ffmpeg", "-v", "error", "-i", join(d, `${i}.jpg`), "-vf", "scale=96:54,format=gray", "-f", "rawvideo", "-"])).out))); const once = new Map(faults.map((f) => [f.replace(/^[\d.]+s: /, ""), f])); res.push({ id: s.scene.id, jpeg: r.out, times: times.map((t) => t - s!.start), faults: [...once.values()].slice(0, 6) }); } finally { rmSync(d, { recursive: true, force: true }); }
      }
    } finally { await c.close(); }
  }));
  // A match cut that does not match is seen by everyone and named by nobody.
  for (const s of list) { const was = slots[s.i - 1], a = was && edges.get(was.scene.id)?.[1], b = edges.get(s.scene.id)?.[0], r = res.find((x) => x.id === s.scene.id); if (!a || !b || !r || was.scene.out.type !== "cut") continue; let n = 0; for (let i = 0; i < b.length; i++) if (Math.abs(a[i] - b[i]) > 22) n++; const pct = Math.round((100 * n) / b.length); if (pct > 8) r.faults.unshift(`0.0s: ${pct}% of the picture changes at the cut into this scene, so it is not a match cut`); }
  return list.map((s) => res.find((r) => r.id === s.scene.id)!).filter(Boolean);
}
