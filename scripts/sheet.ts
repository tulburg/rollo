/** Contact sheet of a film: bun scripts/sheet.ts <film> <out.png> [from] [to] [count] [cols] */
import { Chrome } from "../server/chrome.ts"; import { load } from "../server/store.ts"; import { openFrames } from "../server/render.ts"; import { layout } from "../engine/timeline.ts"; import { SIZES } from "../shared/types.ts";
import { mkdtempSync } from "node:fs"; import { tmpdir } from "node:os"; import { join } from "node:path";
const [id, out, a, b, n = "24", cols = "4"] = process.argv.slice(2), film = await load(id), { total } = layout(film), from = +(a ?? 0), to = Math.min(+(b ?? total), total), N = +n, [W, H] = SIZES[film.format];
const c = await Chrome.open(), p = await openFrames(process.env.BASE ?? "http://127.0.0.1:4420", id, c, W, H, 1), d = mkdtempSync(join(tmpdir(), "sheet-"));
for (let i = 0; i < N; i++) { const t = from + ((to - from) * i) / (N > 1 ? N - 1 : 1); await p.eval(`window.rollo.seek(${Math.min(t, total - 0.01)})`); await Bun.write(join(d, `${String(i).padStart(3, "0")}.jpg`), await p.shot()); }
await c.close();
await Bun.spawn(["ffmpeg", "-v", "error", "-y", "-framerate", "1", "-i", join(d, "%03d.jpg"), "-vf", `scale=${W > H ? 480 : 240}:-2,tile=${cols}x${Math.ceil(N / +cols)}:padding=6:color=0x888888`, "-frames:v", "1", out]).exited;
console.log(`${film.name}: ${total.toFixed(2)}s, ${film.scenes.length} scenes`);
