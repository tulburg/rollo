import { existsSync, mkdirSync, watch } from "node:fs";
import { tmpdir } from "node:os";
import { basename, join, resolve, sep } from "node:path";
import { uid, type Asset, type Film } from "../shared/types.ts";
import { Chrome, chromePath } from "./chrome.ts";
import { claudePath, direct, Limit, modelName } from "./director.ts";
import { SKILL } from "./rules.ts";
import { insert, polish, produce } from "./studio.ts";
import { details, inside, projects } from "./projects.ts";
import { jobs, startExport, still, strips, sweep } from "./render.ts";
import { thumbPath, thumbs, tidy, used } from "./thumbs.ts";
import * as maker from "./maker.ts";
import { addAsset, assetPath, dir, FILMS, isAudio, list, load, OUT, run, save, trash } from "./store.ts";
/** Claude watches the whole film and mends what is not good enough yet. */
async function rewatch(f: Film, notes: string, wish: string, say: (s: string) => Promise<void> | void) { const r = (await polish(base(), f, notes, { wish, say })).film, n = r.scenes.filter((x, i) => x !== f.scenes[i]).length; return { ...r, said: n ? `${n} ${n === 1 ? "scene is" : "scenes are"} better now` : "Nothing to fix. It holds up." }; }

const PORT = Number(process.env.ROLLO_PORT ?? 4420), WEB = resolve(process.env.ROLLO_WEB_DIR ?? join(import.meta.dir, "../dist"));
const json = (v: unknown, status = 200) => Response.json(v as any, { status });
const base = () => (process.env.ROLLO_DEV ? "http://localhost:5420" : `http://127.0.0.1:${PORT}`);

/** Pages may only load what this server gives them, so nothing in a scene can reach the outside. */
const CSP = "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' blob:; font-src 'self' data:; connect-src 'self' ipc: http://ipc.localhost; worker-src 'self' blob:; object-src 'none'; frame-src 'none'; base-uri 'none'; form-action 'none'";
function file(req: Request, path: string, cache = "no-cache") {
  const f = Bun.file(path), r = req.headers.get("range")?.match(/bytes=(\d+)-(\d*)/), size = f.size, h: Record<string, string> = { "accept-ranges": "bytes", "cache-control": cache, "content-type": f.type };
  if (path.endsWith(".html")) h["content-security-policy"] = CSP;
  if (r) { const a = +r[1], b = r[2] ? Math.min(+r[2], size - 1) : size - 1; if (a >= size) return new Response(null, { status: 416, headers: { "content-range": `bytes */${size}` } }); return new Response(f.slice(a, b + 1), { status: 206, headers: { ...h, "content-range": `bytes ${a}-${b}/${size}`, "content-length": String(b - a + 1) } }); }
  return new Response(f, { headers: h });
}
async function place(film: Film, from: string, name: string, icon = false) { const { color, ...a } = await addAsset(film.id, from, name, icon); film.assets.push(a); return { asset: a as Asset, color }; }

/** A film begins empty. Its scenes come from a project or from what someone asks for, never from a list. */
export async function create(path?: string, o: { wait?: boolean } = {}): Promise<Film> {
  const film: Film = { id: uid("f"), name: "Untitled film", format: "16:9", assets: [], updatedAt: 0, rev: 1, scenes: [], theme: { accent: "#3457f0", font: "inter", backdrop: "studio", grain: true }, sound: { music: "pulse", musicVolume: 0.6, effects: true, effectsVolume: 1 } };
  mkdirSync(join(dir(film.id), "assets"), { recursive: true });
  if (!path) return save(film);
  const d = await details(path); film.name = d.name; film.project = d.path; let accent = d.accent;
  if (d.icon) { const r = await place(film, d.icon, "Icon.png", true); accent = r.color ?? accent; }
  for (const p of d.images.slice(0, 12)) await place(film, inside(p.path), basename(p.path));
  if (accent) film.theme.accent = accent; if (o.wait) return save(film);
  if (claudePath()) { film.making = "Looking at the screens"; film.maker = process.pid; void make(film, d); } else film.note = "Install Claude Code, then press Continue";
  return save(film);
}
const address = (u: string) => (/^https?:\/\//.test(u) ? u : /^(localhost|127\.|\[)/.test(u) ? "http://" + u : "https://" + u);
/** Photographs a page: its first screen, then further down as long as there is something new to see. */
async function shoot(id: string, link: string, most: number, mustSay = ""): Promise<Asset[]> {
  const res: Asset[] = [], c = await Chrome.open();
  try {
    const p = await c.page(link, 1440, 900, 2);
    for (let i = 0; i < 80; i++) { await Bun.sleep(100); if (await p.eval("document.readyState==='complete' && location.href!=='about:blank'").catch(() => false)) break; }
    await Bun.sleep(1200); if (await p.eval("location.protocol").catch(() => "chrome-error:") === "chrome-error:") return res;
    // Another project may be using the same port, so the page has to name this one.
    if (mustSay && !(await p.eval("(document.title + ' ' + document.body.innerText).toLowerCase()")).includes(mustSay.toLowerCase())) return res;
    for (let i = 0; i < most; i++) {
      if (i && !(await p.eval(`(()=>{const e=document.scrollingElement,b=e.scrollTop;e.scrollTo({top:b+820,behavior:'instant'});return e.scrollTop-b>300})()`))) break;
      if (i) await Bun.sleep(700); const tmp = join(tmpdir(), uid("cap") + ".png"); await Bun.write(tmp, await p.shot({ format: "png" }));
      const { color, ...a } = await addAsset(id, tmp, new URL(link).hostname.replace(/^www\./, "") + (i ? ` ${i + 1}` : "") + ".png"); await run(["rm", tmp]); res.push(a);
    }
  } finally { await c.close(); }
  return res;
}
function alive(pid?: number) { if (!pid || pid === process.pid) return false; try { process.kill(pid, 0); return true; } catch { return false; } }
/** Claude writes the film, watches it back, and fixes it. */
async function make(film: Film, d: Awaited<ReturnType<typeof details>>) {
  let cur = film, note = "", paused = false;
  const stage = async (making: string) => { cur = await save({ ...cur, making }); };
  try {
    await Bun.sleep(50);
    // Too few pictures to carry a film: photograph the running app and the project's site.
    if (d.images.length < 4 && cur.assets.length < d.images.length + 2 && chromePath()) for (const l of d.live) { const got = await shoot(cur.id, l, /localhost|127\./.test(l) ? 1 : 4, d.name).catch(() => []); cur = { ...cur, assets: [...cur.assets, ...got.filter((a) => (a.detail ?? 1) > 0.05)] }; }
    const others = (await list()).map((x) => x.film).filter((f) => f.id !== cur.id && f.concept);
    cur = await produce(base(), cur, d, others, async (making, f) => { if (f) cur = { ...f, making }; if (existsSync(join(dir(cur.id), "film.json"))) await stage(making); });
  } catch (e: any) { note = String(e?.message ?? e); paused = existsSync(join(dir(cur.id), "work.json")) || e instanceof Limit; console.error("make:", note); }
  // Deleted while Claude was working: leave it deleted.
  if (!existsSync(join(dir(film.id), "film.json"))) return;
  const { making, maker, note: _, paused: __, ...done } = cur; await save({ ...done, ...(note ? { note } : {}), ...(paused ? { paused } : {}) });
}
if (!process.env.ROLLO_CLI) { sweep(); tidy(); }
// A film left half made, because Rollo was closed, is picked up again.
if (!process.env.ROLLO_CLI) for (const { film: f } of await list()) if (f.making && !alive(f.maker)) {
  const { making, maker, ...r } = f, d = claudePath() && f.project && existsSync(f.project) ? await details(f.project).catch(() => null) : null;
  if (d) { const again = await save({ ...r, making: "Looking at the screens", maker: process.pid }); void make(again, d); } else await save({ ...r, note: "Rollo was closed while Claude was working" } as Film);
}

/** Work that takes Claude minutes. The page asks how it is going instead of holding a line open. */
type Task = { id: string; state: "working" | "done" | "failed"; say: string; result?: any; error?: string }; const tasks = new Map<string, Task>();
function task(f: (say: (s: string) => void) => Promise<any>): Task { const t: Task = { id: uid("t"), state: "working", say: "Starting" }; tasks.set(t.id, t); f((s) => { t.say = s; }).then((r) => { t.result = r; t.state = "done"; }, (e) => { console.error("task:", e?.message); t.error = String(e?.message ?? e); t.state = "failed"; }); return { ...t }; }

const listeners = new Set<(id: string) => void>();
/** Anything that edits a film file on disk (an agent, a script) shows up in the app at once. */
watch(FILMS, { recursive: true }, (_, f) => { if (f && String(f).endsWith("film.json")) for (const l of listeners) l(String(f).split(sep)[0]); });

async function api(req: Request, url: URL): Promise<Response> {
  const m = req.method, seg = url.pathname.split("/").slice(2), body = async () => (await req.json()) as any;
  if (seg[0] === "status") return json({ chrome: !!chromePath(), claude: !!claudePath(), model: modelName(), skill: SKILL, ffmpeg: !!Bun.which("ffmpeg"), out: OUT });
  if (seg[0] === "music") { if (m === "POST") { if (seg[1] === "get") maker.get(); else if (seg[1] === "leave") maker.stopGetting(); else if (seg[1] === "stop") maker.stopMaking(); else if (seg[1] === "heard") maker.heard(); else if (seg[1] === "site" || seg[1] === "license") await run(["open", maker.LINKS[seg[1]]]); else return json({ error: "Not found" }, 404); } return json(maker.music()); }
  if (seg[0] === "projects") return json(projects());
  if (seg[0] === "project") return json(await details(url.searchParams.get("path") ?? ""));
  if (seg[0] === "peek") { // a small picture of a project file, for choosing
    const p = inside(url.searchParams.get("path") ?? ""); if (!/\.(png|jpe?g|webp|svg|mp4|mov)$/i.test(p)) return json({ error: "Not a picture" }, 400); if (/\.svg$/i.test(p)) return file(req, p);
    const cache = join(tmpdir(), "rollo-peek"); mkdirSync(cache, { recursive: true }); const to = join(cache, `${Bun.hash(p + Bun.file(p).lastModified)}.png`);
    if (!existsSync(to)) await run(["ffmpeg", "-v", "error", "-y", "-i", p, "-frames:v", "1", "-vf", "scale='min(480,iw)':-2", to]); return file(req, to, "max-age=3600");
  }
  if (seg[0] === "events") { let l: (id: string) => void, beat: Timer; return new Response(new ReadableStream({ start(c) { l = (id) => { try { c.enqueue(`data: ${id}\n\n`); } catch {} }; listeners.add(l); c.enqueue(": hi\n\n"); beat = setInterval(() => { try { c.enqueue(": \n\n"); } catch {} }, 5000); }, cancel() { listeners.delete(l); clearInterval(beat); } }), { headers: { "content-type": "text/event-stream", "cache-control": "no-cache" } }); }
  if (seg[0] === "jobs") { const j = jobs.get(seg[1]); if (!j) return json({ error: "No such export" }, 404); if (m === "DELETE") j.stop?.(); const { stop, ...r } = j; return json(r); }
  if (seg[0] === "tasks") { const t = tasks.get(seg[1]); if (!t) return json({ error: "Rollo was restarted while Claude was working. Ask again." }, 404); if (t.state !== "working") tasks.delete(seg[1]); return json(t); }
  if (seg[0] === "skill" && m === "POST") { await run(["open", SKILL]); return json({}); }
  if (seg[0] === "reveal" && m === "POST") { const j = jobs.get((await body()).job); if (j?.path) await run(["open", "-R", j.path]); return json({}); }
  if (seg[0] === "films") {
    if (!seg[1]) return m === "POST" ? json(await body().then((b) => create(b.path))) : json(await list());
    const id = seg[1];
    if (!seg[2]) { if (m === "GET") return json(await load(id)); if (m === "DELETE") { trash(id); return json({}); } if (m === "PUT") { const f = await body(); if (f.id !== id) return json({ error: "Wrong film" }, 400); return json(await save(f)); } }
    if (seg[2] === "continue") { const f = await load(id); if (f.making) return json(f); if (!f.project || !existsSync(f.project)) return json({ error: "This film's project folder is gone." }, 400); const { note, paused, ...r } = f, again = await save({ ...r, making: "Picking up where it stopped", maker: process.pid }); void make(again, await details(f.project)); return json(again); }
    if (seg[2] === "copy") { const f = await load(id), to = uid("f"); mkdirSync(dir(to), { recursive: true }); await run(["cp", "-R", join(dir(id), "assets"), join(dir(to), "assets")]); return json(await save({ ...f, id: to, name: f.name + " copy" })); }
    if (seg[2] === "import") { const f = { id, assets: [] } as unknown as Film, res = []; for (const p of (await body()).paths) res.push((await place(f, inside(p), basename(p))).asset); return json(res); }
    if (seg[2] === "upload") { const name = decodeURIComponent(url.searchParams.get("name") ?? "file.png"); if (!isAudio(name) && !/\.(png|jpe?g|webp|gif|svg|mp4|mov|webm|m4v)$/i.test(name)) return json({ error: "Use a picture, a video or a music file." }, 400); const tmp = join(tmpdir(), uid("up")); await Bun.write(tmp, await req.arrayBuffer()); if (isAudio(name)) { const to = uid("m") + name.slice(name.lastIndexOf(".")).toLowerCase(); await run(["mv", tmp, assetPath(id, to)]); return json({ audio: to }); } const { color, ...a } = await addAsset(id, tmp, name, url.searchParams.get("icon") === "1"); await run(["rm", tmp]); return json(a); }
    if (seg[2] === "capture") {
      const { url: u } = await body(); const tmp = join(tmpdir(), uid("cap") + ".png");
      if (u) { const [a] = await shoot(id, address(u), 1); return a ? json(a) : json({ error: "That page did not open. Check that it is running." }, 400); }
      // The system's own window picker: the person clicks the window they want, or presses Esc.
      await run(["screencapture", "-i", "-W", "-o", "-x", tmp]); if (!existsSync(tmp)) return json({ error: "Nothing was captured. If no picker appeared, allow Rollo under Screen & System Audio Recording in System Settings." }, 400);
      const { color, ...a } = await addAsset(id, tmp, "Window.png"); return json(a);
    }
    if (seg[2] === "direct" || seg[2] === "scene") {
      const { ask, film, scene, after, files } = await body(), f = film as Film, kind = seg[2], wish = String(ask ?? "").slice(0, 4000); if (f?.id !== id) return json({ error: "Wrong film" }, 400);
      return json(task(async (say) => {
        const d = f.project && existsSync(f.project) ? await details(f.project).catch(() => null) : null, notes = d?.readme ?? "";
        if (kind === "scene") return insert(base(), f, after ?? null, wish, d, say);
        const sent = (Array.isArray(files) ? files : []).slice(0, 12).map((x: any) => ({ id: f.assets.find((a) => a.id === x?.id)?.id, name: String(x?.name ?? "").slice(0, 120), text: x?.text ? String(x.text).slice(0, 40_000) : undefined }));
        say("Looking at the film"); const shots = await strips(base(), f, scene ? { only: [scene] } : { count: 3, width: 480 }); say("Working on it");
        const r = await direct(f, wish, notes, { scene, sent, shots: shots.map((x) => ({ label: `Scene ${x.id} as it is now:`, jpeg: x.jpeg })) });
        return r === "watch" ? rewatch(f, notes, wish, say) : r;
      }));
    }
    if (seg[2] === "export") { const busy = [...jobs.values()].find((j) => j.state === "working"); if (busy) return json({ error: "Another export is still running." }, 409); const { stop, ...j } = startExport(base(), await load(id), await body()) as any; return json(j); }
    if (seg[2] === "music") { const f = (await body()) as Film; if (f?.id !== id) return json({ error: "Wrong film" }, 400); maker.make(f); return json(maker.music()); }
    if (seg[2] === "thumbs") { const { want } = await body(); return json(await thumbs(base(), () => load(id), Array.isArray(want) ? want : [])); }
    if (seg[2] === "still") return new Response(new Uint8Array(await still(base(), await load(id), Number(url.searchParams.get("t") ?? 0), Number(url.searchParams.get("scale") ?? 1))), { headers: { "content-type": "image/jpeg" } });
  }
  return json({ error: "Not found" }, 404);
}

const local = /^(https?|tauri):\/\/(localhost|127\.0\.0\.1|tauri\.localhost)(:\d+)?$/;
Bun.serve({
  port: PORT, hostname: "127.0.0.1", idleTimeout: 255, maxRequestBodySize: 2 ** 31,
  async fetch(req, server) {
    const url = new URL(req.url), origin = req.headers.get("origin");
    // Only this Mac's own pages may talk to Rollo.
    if ((origin && !local.test(origin)) || !/^(localhost|127\.0\.0\.1)(:\d+)?$/.test(req.headers.get("host") ?? "") || req.headers.get("sec-fetch-site") === "cross-site") return json({ error: "Not allowed" }, 403);
    try {
      /* Claude may think for minutes, and its answer must not be cut off. */ if (url.pathname.startsWith("/api/")) server.timeout(req, 0);
      if (url.pathname.startsWith("/api/")) return await api(req, url);
      if (url.pathname.startsWith("/thumbs/")) { const p = thumbPath(url.pathname.slice(8)); if (!p) return json({ error: "Missing picture" }, 404); used(p); return file(req, p, "max-age=31536000, immutable"); }
      if (url.pathname.startsWith("/files/")) { const [, , id, f] = url.pathname.split("/"), p = assetPath(id, decodeURIComponent(f)); return existsSync(p) ? file(req, p, "max-age=31536000, immutable") : json({ error: "Missing file" }, 404); }
      const p = resolve(WEB, "." + (url.pathname === "/" ? "/index.html" : url.pathname)); if (p.startsWith(WEB + sep) && existsSync(p)) return file(req, p, p.includes("/assets/") ? "max-age=31536000, immutable" : "no-cache");
      return json({ error: "Not found" }, 404);
    } catch (e: any) { console.error(e); return json({ error: String(e?.message ?? e) }, 500); }
  },
});
if (!process.env.ROLLO_CLI) console.log(`Rollo server on http://127.0.0.1:${PORT}`);
// Started by the desktop app: leave when it does.
const parent = Number(process.env.ROLLO_PARENT_PID); if (parent) setInterval(() => { try { process.kill(parent, 0); } catch { process.exit(0); } }, 2000);
