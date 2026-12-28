/** Make a film from the command line: bun run make ~/Developer/my-app */
import { resolve } from "node:path";
const at = process.env.ROLLO_URL ?? "http://127.0.0.1:4420", path = resolve(process.argv[2] ?? "."), post = await fetch(at + "/api/films", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ path }) }).catch(() => { console.error("Open Rollo first, then run this again."); process.exit(1); });
let f: any = await post.json(); if (f.error) { console.error(f.error); process.exit(1); }
let said = ""; while (f.making) { if (f.making !== said) console.log((said = f.making) + "…"); await Bun.sleep(1500); f = await (await fetch(`${at}/api/films/${f.id}`)).json(); }
console.log(f.note ? `Claude could not finish (${f.note}). Press Continue on the film in Rollo.` : "Done."); console.log(`${f.name} · ${f.scenes.length} scenes · ${f.id}`); for (const s of f.scenes) console.log(`  ${s.type.padEnd(8)} ${String(s.duration).padStart(4)}s  ${s.props.title ?? ""}  → ${s.out.type}`);
export {};
