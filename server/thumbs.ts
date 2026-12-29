/** The small pictures on the timeline. Each is drawn once and kept, so the timeline has pictures to move and not whole scenes. */
import { existsSync, mkdirSync, readdirSync, rmSync, statSync, utimesSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import pkg from "../package.json";
import { SIZES, THUMB_AT, type Film } from "../shared/types.ts";
import { Chrome, type Page } from "./chrome.ts";
import { openFrames } from "./render.ts";

const DIR = process.env.ROLLO_CACHE_DIR ?? join(homedir(), "Library/Caches/Rollo/thumbs"), HIGH = 256;
const at = (key: string) => join(DIR, `${key}.jpg`);
export const thumbPath = (file: string) => (/^[a-z0-9]+\.jpg$/.test(file) && existsSync(join(DIR, file)) ? join(DIR, file) : null);
/** Everything a scene's picture depends on. Its length is not among it: a longer scene is the same one, played slower. */
export const keyOf = (f: Film, id: string, i: number) => { const s = f.scenes.find((x) => x.id === id)!; return Bun.hash(JSON.stringify([pkg.version, HIGH, f.id, f.format, f.theme, f.kit, f.assets.map((a) => a.file), s.type, s.tone, s.props, s.props.made ? 0 : s.duration, i])).toString(36); };

/** One Chrome stays open for a few seconds after its last picture, because pictures are asked for in bursts. */
let chrome: Chrome | undefined, open: { film: string; page: Page } | undefined, idle: Timer | undefined, line: Promise<unknown> = Promise.resolve();
const shut = async () => { const c = chrome; chrome = open = undefined; await c?.close().catch(() => {}); };
async function page(base: string, f: Film): Promise<Page> {
  if (chrome?.tired) await shut(); const [W, H] = SIZES[f.format], id = `${f.id} ${f.updatedAt}`; if (open?.film === id) return open.page;
  await open?.page.close(); open = undefined; chrome ??= await Chrome.open(); open = { film: id, page: await openFrames(base, f.id, chrome, W, H, HIGH / H) }; return open.page;
}
/** Draws what is missing and says where each picture is. */
export function thumbs(base: string, load: () => Promise<Film>, want: { id: string; i: number }[]): Promise<Record<string, string>> {
  const job = line.catch(() => {}).then(async () => {
    clearTimeout(idle); mkdirSync(DIR, { recursive: true }); const f = await load(), res: Record<string, string> = {};
    try {
      for (const { id, i } of want.slice(0, 40)) { if (!f.scenes.some((s) => s.id === id) || !(i >= 0 && i < THUMB_AT.length)) continue; const key = keyOf(f, id, i), p = at(key);
        if (!existsSync(p)) for (let go = 1; ; go++) try { const pg = await page(base, f); await pg.eval(`window.rollo.lone(${JSON.stringify(id)}, ${THUMB_AT[i]})`); await Bun.write(p, new Uint8Array(await pg.shot({ quality: 86 }))); break; } catch (e) { await shut(); if (go > 1) throw e; }
        res[`${id}/${i}`] = `${key}.jpg`; }
      return res;
    } finally { idle = setTimeout(() => void (line = line.catch(() => {}).then(shut)), 4000); }
  });
  line = job; return job;
}
/** Pictures nobody has looked at for a month are thrown away. */
export function tidy() { if (existsSync(DIR)) for (const f of readdirSync(DIR)) if (f.endsWith(".jpg") && Date.now() - statSync(join(DIR, f)).mtimeMs > 30 * 86_400_000) rmSync(join(DIR, f), { force: true }); }
export const used = (p: string) => { const d = new Date(); try { if (Date.now() - statSync(p).mtimeMs > 86_400_000) utimesSync(p, d, d); } catch {} };
