/** Reads your Developer folder: what each project is called, says about itself, and looks like. */
import { existsSync, readdirSync, readFileSync, realpathSync, statSync } from "node:fs";
import { basename, dirname, extname, join, relative, resolve, sep } from "node:path";
import { DEV, look } from "./store.ts";

export type Project = { path: string; name: string; tagline: string; icon?: string; shots: number; updatedAt: number };
export type Details = Project & { features: { title: string; body: string }[]; images: { path: string; w: number; h: number; dark: boolean; detail: number }[]; keys: string[]; command?: string; url?: string; note?: string; accent?: string; live: string[]; readme: string };

const SKIP = new Set(["node_modules", ".git", "target", "dist", "build", ".next", "Pods", ".build", "DerivedData", "vendor", ".venv", "venv", "tests", "test", "test-results", "__pycache__", "worktrees", ".claude", ".sources", ".source", "reference", "references", "data", "media", "fixtures", "tools", "harness", "icons", "ios", "android", "node", "attachments"]);
const IMG = /\.(png|jpe?g|webp|mp4|mov)$/i;
export const inside = (p: string) => { const r = realpathSync(resolve(p)), root = realpathSync(DEV); if (r !== root && !r.startsWith(root + sep)) throw new Error("Outside the projects folder"); return r; };

const clean = (s: string) => s.replace(/!\[[^\]]*\]\([^)]*\)/g, "").replace(/\[([^\]]+)\]\([^)]*\)/g, "$1").replace(/<[^>]+>/g, "").replace(/&nbsp;/g, " ").replace(/[*_`]/g, "").replace(/\s+/g, " ").trim();
const sentence = (s: string) => (s.match(/^.*?[.!?](?=\s|$)/)?.[0] ?? s).trim();

function readme(path: string) { for (const n of ["README.md", "readme.md", "Readme.md"]) { const p = join(path, n); if (existsSync(p)) return readFileSync(p, "utf8"); } return ""; }
function icon(path: string): string | undefined {
  const c = ["docs/icon.png", "assets/icon.png", "assets/branding/app-icon.png", "build/icon.png", "src-tauri/icons/icon.png", "icon.png", "public/icon.png", "site/public/icon.png", "public/apple-touch-icon.png", "assets/app-icon.png", "public/icon-512x512.png", "web/public/apple-touch-icon.png", "public/logo.svg", "src/assets/logo.svg"];
  for (const n of c) if (existsSync(join(path, n))) return join(path, n);
  const crates = join(path, "crates"); if (existsSync(crates)) for (const d of readdirSync(crates)) { const p = join(crates, d, "assets/app-icon.png"); if (existsSync(p)) return p; }
}
function pictures(path: string, md: string): string[] {
  const seen = new Map<string, number>(), add = (p: string, s: number) => { try { if (statSync(p).size > 12000) seen.set(p, Math.max(seen.get(p) ?? 0, s)); } catch {} };
  for (const m of md.matchAll(/(?:!\[[^\]]*\]\(|src=")([^)"\s]+)/g)) if (IMG.test(m[1]) && !/^https?:/.test(m[1]) && !/icon|logo|favicon|badge/i.test(basename(m[1]))) add(join(path, m[1]), 10);
  const walk = (d: string, depth: number) => { let es; try { es = readdirSync(d, { withFileTypes: true }); } catch { return; } for (const e of es) { if (e.isDirectory()) { if (depth < 4 && !SKIP.has(e.name) && !e.name.startsWith(".")) walk(join(d, e.name), depth + 1); } else if (IMG.test(e.name) && !/icon|logo|favicon|avatar|square\d|badge|sample|^bg\b|background|texture/i.test(e.name)) { const r = relative(path, join(d, e.name)); add(join(d, e.name), (/screen|shot|preview|demo|hero|home|board|editor/i.test(r) ? 6 : 1) + (/docs|site|marketing/i.test(r) ? 2 : 0)); } } };
  walk(path, 0);
  return [...seen].sort((a, b) => b[1] - a[1]).slice(0, 40).map((x) => x[0]);
}
function basics(path: string): Project & { md: string } {
  const md = readme(path), lines = md.split("\n"); let pkg: any = {}; try { pkg = JSON.parse(readFileSync(join(path, "package.json"), "utf8")); } catch {}
  const h1 = clean(lines.find((l) => /^#\s/.test(l))?.replace(/^#\s+/, "") ?? md.match(/<h1[^>]*>([\s\S]*?)<\/h1>/)?.[1] ?? "");
  const name = h1 && h1.length < 26 && !/template|react \+/i.test(h1) ? h1 : basename(path).replace(/\.(md|js)$/, "");
  const strong = clean(md.slice(0, 1500).match(/<(?:b|strong)>([\s\S]*?)<\/(?:b|strong)>/)?.[1] ?? "");
  const para = lines.map((l) => l.trim()).find((l) => l && !/^(#|<|!\[|>|\||-|\*\s|```|\[!)/.test(l) && clean(l).length > 24) ?? "";
  const tagline = sentence(strong.length > 14 ? strong : clean(para) || clean(pkg.description ?? ""));
  return { path, name, tagline: /template provides a minimal setup/i.test(tagline) ? "" : tagline, icon: icon(path), shots: 0, updatedAt: statSync(path).mtimeMs, md };
}
/** Where the project can be seen running: its own dev address, then its website. */
function live(path: string, site?: string): string[] {
  const read = (f: string) => { try { return readFileSync(join(path, f), "utf8"); } catch { return ""; } }, res: string[] = [];
  const dev = read("src-tauri/tauri.conf.json").match(/"devUrl"\s*:\s*"(http:\/\/(?:localhost|127\.0\.0\.1):\d+)/)?.[1] ?? (() => { const v = read("vite.config.ts") || read("vite.config.js"), p = v.match(/\bport\s*:\s*(\d{4,5})/)?.[1]; return p ? `http://localhost:${p}` : v ? "http://localhost:5173" : ""; })();
  if (dev) res.push(dev); let home = site ?? ""; try { home ||= JSON.parse(read("package.json")).homepage ?? ""; } catch {}
  if (home && !/github\.com/.test(home)) res.push(/^https?:/.test(home) ? home : "https://" + home); return res;
}
let cache: { at: number; list: Project[] } | null = null;
export function projects(): Project[] {
  if (cache && Date.now() - cache.at < 30_000) return cache.list;
  const res: Project[] = [], self = resolve(import.meta.dir, "..");
  for (const e of readdirSync(DEV, { withFileTypes: true })) {
    if (!e.isDirectory() || e.name.startsWith(".")) continue; const path = join(DEV, e.name); if (path === self) continue;
    try { const { md, ...b } = basics(path); if (!md && !b.icon) continue; res.push({ ...b, shots: pictures(path, md).length }); } catch {}
  }
  // Projects with something to show come first, then the ones touched last.
  res.sort((a, b) => Number(!!b.icon) * 2 + Number(b.shots > 0) * 2 - Number(!!a.icon) * 2 - Number(a.shots > 0) * 2 || b.updatedAt - a.updatedAt);
  cache = { at: Date.now(), list: res }; return res;
}

export async function details(p: string): Promise<Details> {
  const path = inside(p), { md, ...b } = basics(path);
  const features: Details["features"] = [];
  let sec = ""; for (const raw of md.split("\n")) {
    if (/^#{2,3}\s/.test(raw)) sec = clean(raw.replace(/^#+/, "")).toLowerCase();
    const m = raw.match(/^\s*[-*]\s+\*\*(.+?)\*\*[:.]?\s*(.*)$/);
    if (m && !/requirement|install|develop|build|test|licen|where things|troubl/.test(sec)) { const title = clean(m[1]).replace(/[.:]$/, ""); if (title.length < 42) features.push({ title, body: sentence(clean(m[2])) }); }
  }
  const pics = await Promise.all(pictures(path, md).slice(0, 24).map(async (x, i) => ({ path: x, rank: i, ...(await look(x)) })));
  const kept: string[] = [], far = (h = "") => { if (kept.some((k) => [...k].filter((c, i) => c !== h[i]).length < 13)) return false; kept.push(h); return true; };
  const images = pics.filter((x) => (x.w ?? 0) >= 560 && (x.h ?? 0) >= 380 && x.w! / x.h! > 0.42 && x.w! / x.h! < 2.6 && (x.detail ?? 0) > 0.05)
    .sort((a, c) => (c.detail! * 5 + Math.min(1.4, c.w! / 1600) - c.rank * 0.16) - (a.detail! * 5 + Math.min(1.4, a.w! / 1600) - a.rank * 0.16)).filter((x) => far(x.hash)).map((x) => ({ path: x.path, w: x.w!, h: x.h!, dark: !!x.dark, detail: x.detail! }));
  const keys = [...new Set([...md.matchAll(/[⌘⌥⌃⇧]+[A-Z0-9\[\]]/g)].map((m) => [...m[0]].join(" ")).concat([...md.matchAll(/\b(Cmd|Ctrl)\+(?:(Shift|Alt|Option)\+)?([A-Z0-9])\b/g)].map((m) => [m[1] === "Cmd" ? "⌘" : "⌃", m[2] ? (m[2] === "Shift" ? "⇧" : "⌥") : "", m[3]].filter(Boolean).join(" "))))].slice(0, 4);
  const command = [...md.matchAll(/```(?:bash|sh|shell|zsh)?\n([\s\S]*?)```/g)].map((m) => m[1].trim().split("\n")[0].replace(/\s+#.*$/, "")).find((l) => /^(brew|npx|npm|bun|cargo|make|curl|pip|\w+ (init|connect|app|start))/.test(l) && l.length < 60);
  const url = md.match(/https?:\/\/(?!img\.|github\.com|www\.gpui|bun\.sh|rustup|localhost)[\w.-]+\.(?:dev|app|com|io|design|sh)\b/)?.[0]; let repo = "";
  try { repo = readFileSync(join(path, ".git/config"), "utf8").match(/github\.com[:/]([\w.-]+\/[\w.-]+?)(?:\.git)?\s/)?.[1] ?? ""; } catch {}
  // A fork's remote points at someone else's project; that is not where to get this one.
  if (repo && new RegExp(`fork of[^\\n]{0,80}github\\.com/${repo.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`, "i").test(md)) repo = "";
  const own = md.match(/https?:\/\/[\w.-]+\.(?:dev|app|io|com)\b(?=[^\n]*(?:Website|website))/)?.[0];
  const mac = /macos|\bmac\b/i.test(md), open = /MIT license|open source|license-MIT/i.test(md);
  const accent = b.icon ? (await look(b.icon)).color ?? pics[0]?.color : pics[0]?.color; void url;
  return { ...b, features: features.slice(0, 10), images, shots: images.length, keys, command, url: own?.replace(/^https?:\/\//, "") ?? (repo ? `github.com/${repo}` : undefined), note: [mac ? "macOS" : "", open ? "Open source" : ""].filter(Boolean).join(" · ") || undefined, accent, live: live(path, own), readme: md.slice(0, 7000) };
}
export const ext = extname, parent = dirname;
