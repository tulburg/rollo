import { useSyncExternalStore } from "react";
import { uid, type Asset, type Film, type Scene } from "../shared/types.ts";
import { defOf, TRANSITIONS } from "../engine/registry.ts";
import { dropScene } from "../engine/songs.ts";
import { layout } from "../engine/timeline.ts";
import * as P from "./player.ts";

export type Sel = { kind: "scene" | "cut"; id: string } | null;
export type Job = { id: string; state: string; done: number; total: number; startedAt: number; endedAt?: number; path?: string; error?: string; note: string };
/** What Claude is doing right now. "after" says where the new scene will land. */
export type Asking = { say: string; since: number; scene?: boolean; after?: string | null };
type State = { screen: "home" | "edit"; film: Film | null; sel: Sel; view: "stage" | "flow"; sheet: null | { kind: "scene"; at: number } | { kind: "media"; pick?: (a: Asset) => void; icon?: boolean } | { kind: "export" }; saving: "saved" | "saving" | "failed"; toast: { text: string; bad?: boolean; undo?: boolean } | null; job: Job | null; asking: Asking | null; /** This frame as the video draws it: a picture, or on its way. */ exact: string | null };
let s: State = { screen: "home", film: null, sel: null, view: "stage", sheet: null, saving: "saved", toast: null, job: null, asking: null, exact: null };
const subs = new Set<() => void>();
export const get = () => s;
export function set(p: Partial<State>) { s = { ...s, ...p }; subs.forEach((f) => f()); }
export function use<T>(f: (s: State) => T): T { return useSyncExternalStore((c) => (subs.add(c), () => subs.delete(c)), () => f(s)); }

export async function api<T = any>(path: string, o: { method?: string; body?: any; raw?: BodyInit } = {}): Promise<T> {
  let r: Response;
  try { r = await fetch("/api/" + path, { method: o.method ?? (o.body || o.raw ? "POST" : "GET"), headers: o.body ? { "content-type": "application/json" } : undefined, body: o.raw ?? (o.body ? JSON.stringify(o.body) : undefined) }); }
  catch { throw new Error("Rollo's engine is not running. Quit Rollo and open it again."); }
  const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error ?? "That did not work."); return j;
}
let tt: Timer | undefined;
export function toast(text: string, o: { bad?: boolean; undo?: boolean } = {}) { clearTimeout(tt); set({ toast: { text, ...o } }); tt = setTimeout(() => set({ toast: null }), o.bad ? 9000 : 4500); }
export const fail = (e: any) => toast(String(e?.message ?? e), { bad: true });

/* History: quick edits to the same thing become one step. */
let past: Film[] = [], future: Film[] = [], lastKey = "", lastAt = 0, saveTimer: Timer | undefined, dirty = false, writing = false;
export function edit(f: (film: Film) => Film, key = "") {
  const film = s.film; if (!film) return; const now = Date.now();
  if (!key || key !== lastKey || now - lastAt > 900) { past.push(film); if (past.length > 200) past.shift(); }
  lastKey = key; lastAt = now; future = []; commit(f(film));
}
function commit(film: Film) { set({ film }); dirty = true; set({ saving: "saving" }); clearTimeout(saveTimer); saveTimer = setTimeout(flush, 450); }
export async function flush() {
  clearTimeout(saveTimer); const film = s.film; if (!film || !dirty) return; dirty = false; writing = true;
  try { await api("films/" + film.id, { method: "PUT", body: film }); if (!dirty) set({ saving: "saved" }); } catch (e) { dirty = true; set({ saving: "failed" }); saveTimer = setTimeout(flush, 3000); } finally { writing = false; }
}
export function undo() { const f = past.pop(); if (!f || !s.film) return; future.push(s.film); lastKey = ""; commit(f); tidy(); }
export function redo() { const f = future.pop(); if (!f || !s.film) return; past.push(s.film); lastKey = ""; commit(f); tidy(); }
export const canUndo = () => past.length > 0, canRedo = () => future.length > 0;
const tidy = () => { if (s.sel && !s.film!.scenes.some((x) => x.id === s.sel!.id)) set({ sel: null }); };

export async function open(id: string) { const film = await api<Film>("films/" + id); past = []; future = []; dirty = false; set({ film, screen: "edit", sel: null, view: "stage", sheet: null, saving: "saved" }); history.replaceState(null, "", "#" + id); }
export async function home() { await flush(); history.replaceState(null, "", " "); set({ screen: "home", sel: null, sheet: null }); }
window.addEventListener("pagehide", () => { if (dirty && s.film) fetch("/api/films/" + s.film.id, { method: "PUT", body: JSON.stringify(s.film), headers: { "content-type": "application/json" }, keepalive: true }); });

const core = (f: Film) => JSON.stringify([f.name, f.format, f.theme, f.sound, f.scenes, f.assets]);
new EventSource("/api/events").onmessage = async (e) => {
  if (s.screen !== "edit" || !s.film || e.data !== s.film.id || dirty || writing) return;
  try { const f = await api<Film>("films/" + e.data); if (s.film && f.id === s.film.id && !dirty && core(f) !== core(s.film)) { past.push(s.film); lastKey = ""; set({ film: f }); tidy(); toast("Updated from the file", { undo: true }); } } catch {}
};

/* Claude */
export const NEW_IDEA = "Throw this scene's staging away and design it again with a clearly different idea: another moment, composition and motion. Keep what it says about the product and how it meets the scenes around it.";
type Task = { id: string; state: "working" | "done" | "failed"; say: string; result?: any; error?: string };
/** Claude can take minutes, so the work runs in the engine and the app asks how it is going. */
async function claude(path: string, body: any, about: Partial<Asking>): Promise<any> {
  set({ asking: { say: "Starting", since: Date.now(), ...about } });
  let t = await api<Task>(path, { body }), lost = 0;
  while (t.state === "working") { await new Promise((r) => setTimeout(r, 900)); try { t = await api<Task>("tasks/" + t.id); lost = 0; } catch (e) { if (++lost > 5) throw e; } if (s.asking && s.asking.say !== t.say && t.state === "working") set({ asking: { ...s.asking, say: t.say } }); }
  if (t.state === "failed") throw new Error(t.error); return t.result;
}
/** Sends the film to Claude and puts the answer in as one step that can be undone. */
export async function askClaude(ask: string, scene?: string, kind: "direct" | "review" = "direct"): Promise<boolean> {
  const film = s.film; if (s.asking || !film) return false;
  try { if (kind === "review") await flush(); const r = await claude(`films/${film.id}/${kind}`, { ask, film, scene }, {}); if (s.film?.id !== film.id) return false;
    // Scenes edited by hand while Claude was thinking keep those edits unless Claude changed that very scene.
    const was = new Map(film.scenes.map((x) => [x.id, x])), now = new Map(s.film.scenes.map((x) => [x.id, x])), scenes = (r.scenes as Scene[]).filter((x) => now.has(x.id) || !was.has(x.id)).map((x) => (JSON.stringify(x) === JSON.stringify(was.get(x.id)) ? now.get(x.id) ?? x : x)), got = new Set(scenes.map((x) => x.id));
    // A scene that was added in the meantime stays where it is.
    s.film.scenes.forEach((x, i) => { if (!was.has(x.id) && !got.has(x.id)) scenes.splice(i, 0, x); });
    edit((f) => ({ ...f, scenes, theme: r.theme, sound: { ...f.sound, music: r.sound.music }, ...(r.kit ? { kit: r.kit } : {}), ...(r.cover ? { cover: r.cover } : {}) })); tidy(); toast(r.said, { undo: true }); return true; } catch (e) { fail(e); return false; } finally { set({ asking: null }); }
}
/** A message becomes a scene, placed after the one given, or first. */
export async function newScene(ask: string, after: string | null): Promise<string | null> {
  const film = s.film; if (s.asking || !film || !ask.trim()) return null;
  try { const r = await claude(`films/${film.id}/scene`, { ask, film, after }, { after, scene: true }); if (s.film?.id !== film.id) return null;
    edit((f) => { const at = after ? f.scenes.findIndex((x) => x.id === after) + 1 || f.scenes.length : 0, l = [...f.scenes], prev = l[at - 1]; if (prev && r.before && JSON.stringify(prev.out) === JSON.stringify(film.scenes.find((x) => x.id === prev.id)?.out)) l[at - 1] = { ...prev, out: r.before }; l.splice(at, 0, r.scene); return { ...f, scenes: l, ...(r.look ? { theme: r.look.theme, sound: { ...f.sound, music: r.look.music }, concept: r.look.concept } : {}) }; });
    set({ sel: { kind: "scene", id: r.scene.id } }); toast(r.said, { undo: true }); return r.scene.id; } catch (e) { fail(e); return null; } finally { set({ asking: null }); }
}

/** The exporter's own drawing of the frame on screen. It goes away as soon as anything moves. */
export async function showExact() {
  const film = s.film; if (!film || s.exact) return set({ exact: null }); P.pause(); const t = P.now(); set({ exact: "wait" }); await flush(); const gone = () => s.exact !== "wait" || s.film !== film || P.now() !== t;
  try { const r = await fetch(`/api/films/${film.id}/still?t=${Math.min(t, P.total() - 0.01)}&scale=1`); if (!r.ok) throw new Error((await r.json()).error); const b = await r.blob(); if (gone()) return set({ exact: null }); set({ exact: URL.createObjectURL(b) }); } catch (e) { set({ exact: null }); fail(e); }
}

/* Edits */
export const patchScene = (id: string, p: Partial<Scene>, key?: string) => edit((f) => ({ ...f, scenes: f.scenes.map((x) => (x.id === id ? { ...x, ...p } : x)) }), key);
export const patchProps = (id: string, p: Record<string, any>, key?: string) => edit((f) => ({ ...f, scenes: f.scenes.map((x) => (x.id === id ? { ...x, props: { ...x.props, ...p } } : x)) }), key);
export function removeScene(id: string) { const i = s.film!.scenes.findIndex((x) => x.id === id), n = s.film!.scenes[i + 1] ?? s.film!.scenes[i - 1]; /* Two scenes that never met have no match cut between them. */ const p = s.film!.scenes[i - 1], heal = p && n && i < s.film!.scenes.length - 1 && p.out.type === "cut" && s.film!.scenes[i].out.type === "cut"; edit((f) => ({ ...f, scenes: f.scenes.filter((x) => x.id !== id).map((x) => (heal && x.id === p.id ? { ...x, out: { type: "flow", duration: 0.5 } } : x)) })); set({ sel: n ? { kind: "scene", id: n.id } : null }); toast("Scene deleted", { undo: true }); }
export function copyScene(id: string) { const n = uid("s"); edit((f) => ({ ...f, scenes: f.scenes.flatMap((x) => (x.id === id ? [x, { ...structuredClone(x), id: n }] : [x])) })); set({ sel: { kind: "scene", id: n } }); }
export function moveScene(id: string, to: number) { edit((f) => { const i = f.scenes.findIndex((x) => x.id === id), l = [...f.scenes], [x] = l.splice(i, 1); l.splice(to > i ? to - 1 : to, 0, x); return { ...f, scenes: l }; }); }
export function setCut(id: string, type: string) { const t = TRANSITIONS.find((x) => x.type === type)!, old = s.film!.scenes.find((x) => x.id === id)!.out; patchScene(id, { out: { type: t.type, duration: t.duration, ...(t.dir ? { dir: old.dir ?? "left" } : {}) } }); }
/** Moves every cut to the nearest beat by nudging scene lengths. */
export function toBeat(bpm: number) {
  const beat = 60 / bpm; edit((f) => { const top = dropScene(f), scenes = f.scenes.map((x) => ({ ...x })); for (let i = 0; i < scenes.length; i++) { const { slots } = layout({ scenes }), mid = i < scenes.length - 1 ? slots[i].end - slots[i].overlap / 2 : slots[i].end; let /* The drop needs a whole bar, the others a beat. */ step = scenes[i + 1]?.id === top ? beat * 4 : beat, want = Math.round(mid / step) * step; const min = defOf(scenes[i]).min; while (scenes[i].duration + want - mid < min) want += step; scenes[i].duration = +(scenes[i].duration + want - mid).toFixed(3); } return { ...f, scenes }; }); toast("Every cut now lands on the beat", { undo: true });
}
export async function upload(files: Iterable<File>, icon = false): Promise<Asset[]> {
  const film = s.film!, res: Asset[] = [];
  for (const x of files) { const r = await api<any>(`films/${film.id}/upload?name=${encodeURIComponent(x.name)}${icon ? "&icon=1" : ""}`, { raw: x, method: "POST" }); if (r.audio) edit((f) => ({ ...f, sound: { ...f.sound, music: "file", file: r.audio } })); else res.push(r); }
  if (res.length) edit((f) => ({ ...f, assets: [...f.assets, ...res] })); return res;
}
