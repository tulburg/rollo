/** Rollo without its window: what the Rollo skill uses to start a film, check it, look at it and export it. The app starts its own engine with "serve". */
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join, resolve } from "node:path";

const HELP = `rollo start <project folder> [--to <folder>]   begin a film; makes a work folder and prints what is known
rollo check [plan | kit | <scene number>]     what a ruler finds wrong; without a name, everything
rollo look kit | <scene number> | <from>-<to> | film   frames as pictures, to look at
rollo export [--draft] [--anyway]             the finished video, in Movies/Rollo
rollo doctor                                  what is installed and what is missing

check, look and export work on the film started last, or on the work folder you are in. Name another with --in <folder>.`;
const [cmd = "help", ...rest] = process.argv.slice(2), flag = (n: string) => { const i = rest.indexOf("--" + n); if (i < 0) return undefined; const v = rest[i + 1]; return v && !v.startsWith("--") ? v : ""; }, args = rest.filter((x, i) => !x.startsWith("--") && !["--to", "--in"].includes(rest[i - 1]));
if (cmd === "serve") await import("./index.ts");
else if (cmd === "sound") { process.env.ROLLO_CLI = "1"; const { writeSound } = await import("./render.ts"); await writeSound(await Bun.file(rest[0]).json()); process.exit(0); }
else { try { process.exit(await main()); } catch (e: any) { console.error(String(e?.message ?? e)); process.exit(1); } }

async function main(): Promise<number> {
  if (!["start", "check", "look", "export", "doctor"].includes(cmd)) { console.log(HELP); return cmd === "help" ? 0 : 1; }
  process.env.ROLLO_CLI = "1"; const port = await free(); process.env.ROLLO_PORT = String(port);
  // Any folder may be filmed from the command line: whoever typed it chose it.
  if (cmd === "start" && args[0]) process.env.ROLLO_PROJECTS_DIR = dirname(resolve(args[0]));
  const last = join(process.env.ROLLO_DATA_DIR ?? join(homedir(), "Library/Application Support/Rollo"), "last-work"), at = flag("in") ? resolve(flag("in")!) : existsSync("rollo.json") ? process.cwd() : existsSync(last) ? readFileSync(last, "utf8").trim() : "";
  if (cmd !== "start" && at && existsSync(join(at, "rollo.json"))) process.env.ROLLO_PROJECTS_DIR = dirname(JSON.parse(readFileSync(join(at, "rollo.json"), "utf8")).project);
  const store = await import("./store.ts"), { chromePath } = await import("./chrome.ts"), { SKILL } = await import("./rules.ts");
  if (cmd === "doctor") {
    const web = process.env.ROLLO_WEB_DIR ?? join(import.meta.dir, "../dist"), l: [string, boolean, string][] = [["Google Chrome, which draws the frames", !!chromePath(), "https://www.google.com/chrome"], ["ffmpeg, which makes the video", !!Bun.which("ffmpeg") && !!Bun.which("ffprobe"), "brew install ffmpeg"], ["Rollo's drawing page", existsSync(join(web, "render.html")), "run: bun install && bun run build"], ["The rules", !!SKILL, "reinstall Rollo"]];
    for (const [n, ok, how] of l) console.log(`${ok ? "ok      " : "MISSING "} ${n}${ok ? "" : `. ${how}`}`); return l.every((x) => x[1]) ? 0 : 1;
  }
  if (cmd === "start") {
    if (!args[0] || !existsSync(args[0])) throw new Error("Name the project's folder: rollo start ~/Developer/my-app");
    const { create } = await import("./index.ts"), { details } = await import("./projects.ts"), path = resolve(args[0]), d = await details(path), film = await create(path, { wait: true });
    const to = resolve(flag("to") || join(store.OUT, "work", film.name.replace(/[^\w-]+/g, "-") + "-" + film.id.slice(1, 5))); mkdirSync(join(to, "scenes"), { recursive: true }); mkdirSync(join(to, "look"), { recursive: true });
    await Bun.write(join(to, "rollo.json"), JSON.stringify({ film: film.id, project: path, done: {} }, null, 2)); await Bun.write(last, to);
    const others = (await store.list()).map((x) => x.film).filter((f) => f.id !== film.id && f.concept);
    console.log(`Work folder: ${to}\nProject:     ${path}\nName:        ${d.name}\nTagline:     ${d.tagline || "none"}\nLink:        ${d.url ?? "none"}   (copy it exactly, or leave it out if there is none)\nStage:       1920 by 1080\n\nPictures, by asset id. Look at every one:`);
    for (const a of film.assets) console.log(`  ${a.id}  ${a.icon ? "the app icon" : `${a.w}x${a.h} "${a.name}"`}  ${store.assetPath(film.id, a.file)}`); if (!film.assets.length) console.log("  none. Read the interface code even more closely.");
    if (others.length) { console.log("\nFilms that exist. Do not repeat their ideas, staging, opening, ending or order:"); for (const f of others.slice(0, 12)) console.log(`  ${f.name}: ${f.concept}`); }
    console.log(`\nNext: read references/plan.md, study the project, and write ${join(to, "plan.json")}. Then: rollo check plan`); return 0;
  }
  if (!at || !existsSync(join(at, "rollo.json"))) throw new Error("There is no film here yet. Begin with: rollo start <project folder>");
  const { film, plan, faults } = await sync(at), base = `http://127.0.0.1:${port}`, { lint } = await import("./studio.ts"), { strips, startExport, jobs } = await import("./render.ts"), count = plan?.scenes?.length ?? 0;
  const at1 = (i: number) => film.scenes.findIndex((s) => s.id === idOf(film.id, i)), what = args[0] ?? (cmd === "check" ? "all" : "film"), [a, b] = /^\d+(-\d+)?$/.test(what) ? what.split("-").map(Number) : [1, count], range = Array.from({ length: Math.max(0, (b ?? a) - a + 1) }, (_, i) => a + i);
  const say = (name: string, l: string[]) => { console.log(l.length ? `${name}\n${l.map((x) => "  - " + x).join("\n")}` : `${name}: nothing found`); return l.length; };
  let bad = 0; if (["all", "plan"].includes(what)) bad += say("Plan", faults.plan); if (what === "plan") return bad ? 1 : 0;
  if (["all", "kit"].includes(what)) bad += say("Parts", faults.kit); if (cmd === "check" && what === "kit") return bad ? 1 : 0;
  await import("./index.ts");
  if (what === "kit") {
    const { sheetFor } = await import("./studio.ts"), f = sheetFor(film, film.kit!); for (const s of await strips(base, f, { at: [0.5], width: 1200 })) { const p = join(at, "look", `part-${s.id.slice(2)}.jpg`); await Bun.write(p, s.jpeg); console.log(p); }
    console.log("\nLook at each one beside the real pictures. How to judge them is in references/parts.md."); return 0;
  }
  const have = range.filter((i) => at1(i) >= 0), missing = range.filter((i) => at1(i) < 0); for (const i of missing) { console.log(`Scene ${i} is not written yet: ${join(at, "scenes", i + ".txt")}${faults.scenes[i] ? `. ${faults.scenes[i]}` : ""}`); if (what !== "all" && what !== "film") bad++; }
  if (cmd !== "export" && have.length) {
    const ids = have.map((i) => idOf(film.id, i)), near = ids.length === 1 ? [film.scenes[at1(have[0]) - 1]?.id, ...ids].filter(Boolean) as string[] : ids, got = await strips(base, film, { count: 9, only: near, width: cmd === "look" ? 760 : 480 });
    for (const i of have) { const s = got.find((x) => x.id === idOf(film.id, i))!, sc = film.scenes[at1(i)], n = [...lint(film, sc), ...s.faults]; bad += say(`Scene ${i}, "${sc.props.title}"`, n); if (cmd === "look") { const p = join(at, "look", `scene-${i}.jpg`); await Bun.write(p, s.jpeg); console.log(`  frames at ${s.times.map((t) => t.toFixed(1) + "s").join(", ")}, left to right, top to bottom:\n  ${p}`); } }
    if (cmd === "look") console.log("\nOpen the pictures and look. Judge them with references/review.md. The measurements above are sometimes wrong; your eyes decide."); return cmd === "check" && bad ? 1 : 0;
  }
  if (cmd !== "export") return bad ? 1 : 0;
  if (!film.scenes.length) throw new Error("There are no scenes to export yet.");
  const notes = existsSync(join(at, "review.json")) ? await Bun.file(join(at, "review.json")).json().catch(() => null) : null, rounds: any[] = Array.isArray(notes?.rounds) ? notes.rounds : [], weak = (rounds[rounds.length - 1]?.scenes ?? []).filter((s: any) => +s.score < 9);
  if (flag("anyway") === undefined && (missing.length || rounds.length < 2 || weak.length)) { console.log(`Not yet.\n${[missing.length && `  - ${missing.length} planned scenes are not written`, rounds.length < 2 && `  - review.json has ${rounds.length} rounds of watching; a film needs two`, ...weak.map((s: any) => `  - scene ${s.scene} scored ${s.score}: ${s.fix ?? ""}`)].filter(Boolean).join("\n")}\n\nMake them better first. To export as it is, add --anyway.`); return 1; }
  const j = startExport(base, film, { quality: flag("draft") === undefined ? "film" : "draft" }); let said = -1; for (;;) { const n = jobs.get(j.id)!; if (n.state === "done") { console.log(n.path); return 0; } if (n.state !== "working") throw new Error(n.error ?? "The export stopped."); const p = Math.floor((10 * n.done) / Math.max(1, n.total)) * 10; if (p !== said) console.log(`${(said = p)}%`); await Bun.sleep(500); }
}
async function free() { const s = Bun.serve({ port: 0, hostname: "127.0.0.1", fetch: () => new Response() }), p = s.port; await s.stop(true); return p; }
function idOf(film: string, i: number) { return `s${film.slice(1, 9)}${String(i).padStart(2, "0")}`; }

/** Reads the work folder into the film. A file that has not changed since last time leaves its scene alone, so edits made in the app stay. */
async function sync(at: string) {
  const { load, save, dir } = await import("./store.ts"), { sections, codeOf, kitFrom, planFaults, lintKit } = await import("./studio.ts"), { accept, exact, look2 } = await import("./director.ts"), { details } = await import("./projects.ts");
  const own = JSON.parse(readFileSync(join(at, "rollo.json"), "utf8")), read = (p: string) => (existsSync(join(at, p)) ? readFileSync(join(at, p), "utf8") : null), faults = { plan: [] as string[], kit: [] as string[], scenes: {} as Record<number, string> };
  let film = await load(own.film), plan: any = null; const d = await details(own.project), raw = read("plan.json"), changed = (k: string, s: string) => { const h = String(Bun.hash(s)); if (own.done[k] === h) return false; own.done[k] = h; return true; };
  if (!raw) faults.plan.push("there is no plan.json yet"); else try { plan = JSON.parse(raw); } catch (e: any) { faults.plan.push(`plan.json cannot be read: ${e.message}`); }
  if (plan) { faults.plan.push(...planFaults(plan, d, film)); if (changed("plan", raw!)) film = { ...look2(film, { ...plan, scenes: undefined }), concept: String(plan.concept ?? "").slice(0, 600) }; if (plan.peak >= 2) film = { ...film, sound: { ...film.sound, drop: idOf(film.id, plan.peak) } }; }
  const kit = read("kit.txt"); if (!kit) faults.kit.push("there is no kit.txt yet"); else { if (changed("kit", kit)) film = { ...film, kit: kitFrom(sections(kit)) }; if (film.kit) faults.kit.push(...lintKit(film.kit, plan)); }
  const made: Record<number, any> = {};
  for (const [i, p] of (plan?.scenes ?? []).entries()) {
    const n = i + 1, text = read(`scenes/${n}.txt`), id = idOf(film.id, n), was = film.scenes.find((s) => s.id === id); if (!text) continue; const code = codeOf(sections(text)); if (!code) { faults.scenes[n] = "The file has no @@html section"; continue; }
    code.words = { ...p.words, ...code.words }; code.pics = { ...p.pics, ...code.pics }; made[i] = code; if (!changed("scene" + n, text + JSON.stringify([p.title, p.idea, p.duration, p.tone, p.out].map((x) => JSON.stringify(x) ?? ""))) && was) continue;
    const [s] = accept({ ...film, scenes: [] }, { scenes: [{ id, duration: p.duration, tone: p.tone, out: p.out, props: { title: p.title, idea: p.idea }, code }] }), next = film.scenes.filter((x) => x.id !== id), k = next.findIndex((x) => x.id > id && x.id.startsWith(id.slice(0, -2))); next.splice(k < 0 ? next.length : k, 0, s); film = { ...film, scenes: next };
  }
  film = await save(exact(film, d)); await Bun.write(join(dir(film.id), "work.json"), JSON.stringify({ ...(plan ? { plan } : {}), ...(film.kit ? { kit: film.kit } : {}), made })); await Bun.write(join(at, "rollo.json"), JSON.stringify(own, null, 2));
  return { film, plan, faults };
}
