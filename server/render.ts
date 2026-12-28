import { existsSync, mkdirSync, readdirSync, renameSync, rmSync, statSync } from "node:fs";
import { cpus, tmpdir } from "node:os";
import { join } from "node:path";
import { layout } from "../engine/timeline.ts";
import { renderSound, SR, wav } from "../engine/sound.ts";
import { SIZES, uid, type Film } from "../shared/types.ts";
import { Chrome, type Page } from "./chrome.ts";
import { assetPath, OUT, run } from "./store.ts";

export type Quality = "draft" | "standard" | "film";
export type ExportOptions = { quality: Quality; scale: 1 | 2; kind: "mp4" | "gif"; from?: number; to?: number };
export type Job = { id: string; film: string; state: "working" | "done" | "failed" | "stopped"; done: number; total: number; startedAt: number; endedAt?: number; path?: string; error?: string; note: string };
export const jobs = new Map<string, Job & { stop?: () => void }>();

/** What an export left behind when Rollo was closed in the middle of it. */
export function sweep() { if (existsSync(OUT)) for (const f of readdirSync(OUT)) if (/^\.x[a-z0-9]{7}\.(wav|mp4|gif)$/.test(f) && Date.now() - statSync(join(OUT, f)).mtimeMs > 600_000) rmSync(join(OUT, f), { force: true }); }
export async function decode(path: string) { const r = await run(["ffmpeg", "-v", "error", "-i", path, "-f", "f32le", "-ac", "2", "-ar", String(SR), "-"]); if (!r.ok) throw new Error("That music file could not be read."); const f = new Float32Array(r.out.buffer, 0, Math.floor(r.out.byteLength / 4)), n = f.length >> 1, L = new Float32Array(n), R = new Float32Array(n); for (let i = 0; i < n; i++) { L[i] = f[i * 2]; R[i] = f[i * 2 + 1]; } return { L, R }; }

export async function openFrames(base: string, filmId: string, chrome: Chrome, W: number, H: number, scale: number): Promise<Page> {
  const page = await chrome.page(`${base}/render.html?film=${filmId}`, W, H, scale);
  for (let i = 0; i < 300; i++) { if (await page.eval("!!window.rollo").catch(() => false)) break; await Bun.sleep(50); }
  if (!(await page.eval("!!window.rollo").catch(() => false))) throw new Error("The film page did not open. Restart Rollo, then try again.");
  await page.eval("window.rollo.ready()"); return page;
}
/** One still, for covers and for checking a moment. */
export async function still(base: string, film: Film, t: number, scale = 1): Promise<Buffer> { const [W, H] = SIZES[film.format], c = await Chrome.open(); try { const p = await openFrames(base, film.id, c, W, H, scale); await p.eval(`window.rollo.seek(${t})`); return await p.shot(); } finally { await c.close(); } }

export function startExport(base: string, film: Film, ask: Partial<ExportOptions>): Job {
  const o: ExportOptions = { ...ask, kind: ask.kind === "gif" ? "gif" : "mp4", quality: ask.quality ?? "film", scale: ask.scale === 2 ? 2 : 1 };
  const [W, H] = SIZES[film.format], { total } = layout(film), fps = o.kind === "gif" ? 20 : o.quality === "draft" ? 30 : 60, sub = o.quality === "film" && o.kind === "mp4" ? 4 : 1, scale = o.kind === "gif" ? 1 : o.scale;
  const from = o.from ?? 0, to = Math.min(o.to ?? total, total), frames = Math.max(1, Math.round((to - from) * fps)), shots = frames * sub;
  const job: Job & { stop?: () => void } = { id: uid("x"), film: film.id, state: "working", done: 0, total: frames, startedAt: Date.now(), note: "Starting" };
  jobs.set(job.id, job);
  let stopped = false; job.stop = () => { stopped = true; };
  (async () => {
    mkdirSync(OUT, { recursive: true });
    const safe = film.name.replace(/[^\w .-]+/g, "").trim() || "Film"; let name = `${safe}.${o.kind}`; for (let i = 2; existsSync(join(OUT, name)); i++) name = `${safe} ${i}.${o.kind}`;
    const path = join(OUT, name), part = join(OUT, `.${job.id}.${o.kind}`), tmpWav = join(OUT, `.${job.id}.wav`), chromes: Chrome[] = []; let ff: Bun.Subprocess<"pipe", "ignore", "pipe"> | undefined;
    try {
      let sound: string[] = [];
      if (o.kind === "mp4") { const file = film.sound.music === "file" && film.sound.file ? await decode(assetPath(film.id, film.sound.file)) : undefined; const s = renderSound(film, file); await Bun.write(tmpWav, wav({ L: s.L.slice(from * SR, to * SR), R: s.R.slice(from * SR, to * SR) })); sound = ["-i", tmpWav]; }
      const vf = [sub > 1 ? `tmix=frames=${sub},select='eq(mod(n\\,${sub})\\,${sub - 1})',setpts=N/${fps}/TB` : "", o.kind === "gif" ? "scale='if(gt(iw,ih),840,-2)':'if(gt(iw,ih),-2,840)':flags=lanczos,split[a][b];[a]palettegen=max_colors=160:stats_mode=diff[p];[b][p]paletteuse=dither=bayer:bayer_scale=4:diff_mode=rectangle" : "scale=in_range=pc:out_range=tv:out_color_matrix=bt709:flags=bicubic+accurate_rnd+full_chroma_int+full_chroma_inp,format=yuv420p"].filter(Boolean).join(",");
      const enc = o.kind === "gif" ? ["-filter_complex", vf, "-loop", "0"] : ["-vf", vf, "-r", String(fps), "-c:v", "libx264", "-preset", o.quality === "draft" ? "veryfast" : "medium", "-crf", o.quality === "draft" ? "20" : "15", "-profile:v", "high", "-color_primaries", "bt709", "-color_trc", "bt709", "-colorspace", "bt709", "-color_range", "tv", "-c:a", "aac", "-b:a", "256k", "-shortest", "-movflags", "+faststart"];
      ff = Bun.spawn(["ffmpeg", "-v", "error", "-y", "-f", "image2pipe", "-c:v", "mjpeg", "-framerate", String(fps * sub), "-i", "-", ...sound, ...enc, part], { stdin: "pipe", stdout: "ignore", stderr: "pipe" });
      const err = new Response(ff.stderr).text();
      const lanes = Math.max(2, Math.min(scale === 2 ? 5 : 7, Math.floor(cpus().length * 0.6))); job.note = "Opening the film";
      const open = async () => { const c = await Chrome.open(); chromes.push(c); const p = await openFrames(base, film.id, c, W, H, scale); /* Grain is noise a GIF cannot compress. */ if (o.kind === "gif") await p.eval("window.rollo.film.theme.grain = false"); return { c, p }; };
      const pages = await Promise.all(Array.from({ length: lanes }, open));
      job.note = "Rendering";
      // Pages take frames as they come free; the writer puts them back in order.
      const ready = new Map<number, Buffer>(); let next = 0, wrote = 0, wake = () => {};
      // After a few hundred pictures a Chrome can stop giving them. The frame is tried again, then given to a fresh Chrome, and only then given up.
      const lane = async (at: { c: Chrome; p: Page }) => {
        const swap = async () => { await at.c.close().catch(() => {}); chromes.splice(chromes.indexOf(at.c), 1); at = await open(); };
        const frame = async (t: number) => { if (at.c.tired) await swap(); for (let go = 0; ; go++) try { await at.p.eval(`window.rollo.seek(${t})`); return await at.p.shot(scale === 2 ? { quality: 94 } : {}); } catch (e) { if (stopped || go >= 4) throw e; if (go === 0) { await Bun.sleep(60); continue; } console.error(`export: a renderer stopped (${(e as Error).message}), opening another`); await swap(); } };
         while (!stopped) { const i = next++; if (i >= shots) return; while (i - wrote > lanes * 10 && !stopped) await Bun.sleep(8); const f = Math.floor(i / sub), s = i % sub; ready.set(i, await frame(from + (f + (s / sub) * 0.55) / fps)); wake(); }
      };
      const write = (async () => { while (wrote < shots && !stopped) { const b = ready.get(wrote); if (!b) { await Promise.race([new Promise<void>((r) => (wake = r)), Bun.sleep(200)]); continue; } ready.delete(wrote); ff!.stdin.write(b); await ff!.stdin.flush(); wrote++; job.done = Math.floor(wrote / sub); } })();
      await Promise.all([...pages.map(lane), write]);
      if (stopped) { ff.kill(); throw new Error("stopped"); }
      job.note = "Finishing"; ff.stdin.end();
      if ((await ff.exited) !== 0) throw new Error((await err).trim().split("\n").pop() || "The video could not be written.");
      renameSync(part, path); job.path = path; job.state = "done";
    } catch (e: any) { ff?.kill(); rmSync(part, { force: true }); job.state = stopped ? "stopped" : "failed"; job.error = stopped ? undefined : String(e?.message ?? e); }
    finally { job.endedAt = Date.now(); rmSync(tmpWav, { force: true }); await Promise.all(chromes.map((c) => c.close().catch(() => {}))); }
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
