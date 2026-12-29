import { ChevronLeft, CircleAlert, Plus, Settings2 } from "lucide-react";
import { Component, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { FilmView } from "../engine/Film.tsx";
import { nameOf, TRANSITIONS } from "../engine/registry.ts";
import { layout } from "../engine/timeline.ts";
import { SIZES } from "../shared/types.ts";
import { urlOf } from "./Home.tsx";
import { Inspector } from "./Inspector.tsx";
import { removeSound } from "./Music.tsx";
import * as P from "./player.ts";
import { copyScene, edit, fail, flush, get, home, redo, removeScene, set, setCut, showExact, toast, undo, upload, use } from "./store.ts";
import { NewScene } from "./Sheets.tsx";
import { cutRange, selectCut, Timeline, toggleLoop } from "./Timeline.tsx";
import { Words } from "./Words.tsx";
import { Button, Select } from "./ui.tsx";

export class Catch extends Component<{ children: ReactNode; reset?: unknown }, { e: Error | null }> {
  state = { e: null as Error | null }; static getDerivedStateFromError(e: Error) { return { e }; }
  componentDidUpdate(p: { reset?: unknown }) { if (this.state.e && p.reset !== this.props.reset) this.setState({ e: null }); }
  render() { return this.state.e ? <div className="oops">This could not be drawn: {this.state.e.message}. Undo the last change to get it back.</div> : this.props.children; }
}
function Stage() {
  const film = use((s) => s.film)!, t = P.useTime(), playing = P.usePlaying(), box = useRef<HTMLDivElement>(null), [r, set2] = useState([800, 450]), [W, H] = SIZES[film.format], url = useMemo(() => urlOf(film), [film.id]), total = layout(film).total;
  useLayoutEffect(() => { const o = new ResizeObserver(() => set2([box.current!.clientWidth, box.current!.clientHeight])); o.observe(box.current!); return () => o.disconnect(); }, []);
  const w = Math.floor(Math.min(r[0] - SIDE - 20, (r[1] - 40) * (W / H))), h = Math.round((w * H) / W), left = Math.round(Math.min((r[0] - w) / 2, r[0] - SIDE - w)), screen = useRef<HTMLDivElement>(null), trial = use((s) => s.trial);
  const exact = use((s) => s.exact); useEffect(() => { if (get().exact) set({ exact: null }); }, [t, film, playing]); useEffect(() => () => { if (exact?.startsWith("blob:")) URL.revokeObjectURL(exact); }, [exact]);
  // Every scene is built once, a little at a time while nothing plays, so playback never has to stop to build one.
  const [keep, setKeep] = useState<ReadonlySet<string>>(new Set()), ids = film.scenes.map((s) => s.id).join();
  useEffect(() => { const left = ids.split(",").filter((id) => !keep.has(id)); if (!left.length) return; const t = setTimeout(() => setKeep(new Set([...keep, left[0]])), playing ? 400 : 60); return () => clearTimeout(t); }, [ids, keep, playing]);
  const pick = () => { const now = P.now(), at = layout(film).slots.filter((s) => now >= s.start && now < s.end + 0.001).pop(); if (at) set({ sel: { kind: "scene", id: at.scene.id } }); };
  if (!film.scenes.length) return <div className="stage first" ref={box}><div><h2>What happens first?</h2><NewScene at={0} first /></div></div>;
  return <div className={`stage ${playing ? "playing" : ""}`} ref={box} onClick={(e) => { if (e.target === e.currentTarget) set({ sel: null }); }}>
    {w > 60 && <div className="screen" ref={screen} style={{ left, top: Math.round((r[1] - h) / 2) }}><Catch reset={film}><FilmView film={film} t={Math.min(t, total - 0.001)} url={url} width={w} live={playing} keep={keep} /></Catch>{exact && exact !== "wait" && <><img className="exact" src={exact} alt="This frame as the video draws it" /><span className="exactly">As in the video</span></>}{trial && film.scenes[film.scenes.length - 1].id !== trial.id && <Trial {...trial} width={w} />}<Words screen={screen} playing={playing} pick={pick} /></div>}
  </div>;
}
/** Another way across a cut, played over the preview. The film itself is not touched. */
function Trial({ id, type, width }: { id: string; type: string; width: number }) {
  const film = use((s) => s.film)!, i = film.scenes.findIndex((s) => s.id === id), url = useMemo(() => urlOf(film), [film.id]), tr = TRANSITIONS.find((x) => x.type === type)!, [t, setT] = useState(0);
  const mini = useMemo(() => ({ ...film, scenes: [{ ...film.scenes[i], out: { type: tr.type, duration: tr.duration, dir: film.scenes[i].out.dir } }, film.scenes[i + 1]] }), [film, i, type]), [a, b] = useMemo(() => cutRange(layout(mini).slots[0]), [mini]);
  useEffect(() => { P.pause(); let r = 0; const t0 = performance.now(), f = () => { setT(a + (((performance.now() - t0) / 1000) % (b - a))); r = requestAnimationFrame(f); }; f(); return () => cancelAnimationFrame(r); }, [a, b]);
  return <div className="exact"><FilmView film={mini} t={t} url={url} width={width} live /></div>;
}
/** The sidebar floats over the preview. The film keeps to the middle for as long as it fits beside it. */
const SIDE = 280 + 12 + 12;
/** Every cut laid out as a strip, to judge how the film flows without playing it. */
function Flow() {
  const film = use((s) => s.film)!, sel = use((s) => s.sel), { slots } = useMemo(() => layout(film), [film.scenes]), url = useMemo(() => urlOf(film), [film.id]), box = useRef<HTMLDivElement>(null), [w, setW] = useState(0), [W, H] = SIZES[film.format];
  useLayoutEffect(() => { const o = new ResizeObserver(() => setW(Math.floor((box.current!.clientWidth - 32 - 26 - 24) / 7))); o.observe(box.current!); return () => o.disconnect(); }, []);
  useEffect(() => { if (sel?.kind === "cut") document.getElementById("cut-" + sel.id)?.scrollIntoView({ block: "nearest" }); }, [sel?.id]);
  const cw = Math.min(w, 170 * (W / H));
  return <div className="flow" ref={box}>{slots.length < 2 && <div className="void">Add a second scene to see how they flow.</div>}{slots.slice(0, -1).map((s) => { const n = slots[s.i + 1], pad = 0.42, a = s.end - s.overlap - pad, b = s.end + pad, on = sel?.kind === "cut" && sel.id === s.scene.id;
    return <article key={s.scene.id} id={"cut-" + s.scene.id} className={on ? "on" : ""}><header><h3>{nameOf(s.scene)} to {nameOf(n.scene)}<span>{s.overlap ? `${s.overlap.toFixed(2)}s` : ""}</span></h3><div><Select label="Transition" value={s.scene.out.type} options={TRANSITIONS.map((x) => [x.type, x.name])} onChange={(v) => setCut(s.scene.id, v)} /><Button kind="line" onClick={() => { set({ view: "stage" }); selectCut(film, s.scene.id); }}>Play</Button><Button kind="line" icon={<Plus size={16} />} onClick={() => set({ sheet: { kind: "scene", at: n.i } })}>Scene between</Button></div></header>
      <div className="strip">{w > 0 && Array.from({ length: 7 }, (_, i) => { const t = a + ((b - a) * i) / 6; return <button type="button" key={i} aria-label={`Go to ${t.toFixed(2)} seconds`} onClick={() => { P.pause(); P.setLoop(null); P.seek(t); set({ view: "stage", sel: { kind: "cut", id: s.scene.id } }); }}><div style={{ display: "grid", placeItems: "center" }}><FilmView film={film} t={t} url={url} width={cw} still /></div></button>; })}</div></article>; })}</div>;
}
export function Editor() {
  const film = use((s) => s.film)!, view = use((s) => s.view), saving = use((s) => s.saving), settings = use((s) => s.settings), job = use((s) => s.job), [drop, setDrop] = useState(false), depth = useRef(0);
  useEffect(() => { P.reset(); }, [film.id]);
  // Large screens are decoded up front, so playback never waits for one.
  useEffect(() => { const url = urlOf(film), held = film.assets.filter((x) => x.kind === "image").map((x) => { const i = new Image(); i.src = url(x); i.decode().catch(() => {}); return i; }); return () => { held.length = 0; }; }, [film.id, film.assets.length]);
  useEffect(() => { P.prepare(film); if (P.now() > P.total()) P.seek(P.total()); }, [film]);
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement, typing = el.matches?.("input:not([type=range]),textarea"), m = e.metaKey || e.ctrlKey, s = get(); if (s.sheet) return;
      const f = s.film!, { slots, total } = layout(f), key = e.key.toLowerCase(), go = (fn: () => void) => { e.preventDefault(); fn(); };
      if (m && key === "z") { if (el.matches?.("textarea")) return; return go(e.shiftKey ? redo : undo); } if (m && key === "e") return go(() => f.scenes.length && set({ sheet: { kind: "export" } })); if (m && key === "k") return go(() => { if ((s.sel && s.sel.kind !== "scene") || s.settings) set({ sel: null }); requestAnimationFrame(() => document.getElementById("ask")?.focus()); }); if (typing) { if (key === "escape") el.blur(); return; }
      if (m && key === "d" && s.sel?.kind === "scene") return go(() => copyScene(s.sel!.id)); if (m || e.altKey) return;
      if (key === " ") return go(() => { el.blur?.(); P.toggle(); }); if (el.matches?.("input[type=range],[role=listbox]") && key.startsWith("arrow")) return;
      if (key === "arrowleft" || key === "arrowright") return go(() => P.step((key === "arrowleft" ? -1 : 1) * (e.shiftKey ? 10 : 1)));
      if (key === "arrowup" || key === "arrowdown") return go(() => { const marks = [0, ...slots.slice(0, -1).map((q) => q.end - q.overlap / 2), total], t = P.now(); P.pause(); P.seek(key === "arrowup" ? [...marks].reverse().find((x) => x < t - 0.02) ?? 0 : marks.find((x) => x > t + 0.02) ?? total); });
      if (key === "home") return go(() => P.seek(0)); if (key === "end") return go(() => P.seek(total)); if (key === "l") return go(toggleLoop); if (key === "x") return go(() => void showExact()); if (key === "a") return go(() => { const i = f.scenes.findIndex((q) => q.id === s.sel?.id); set({ sheet: { kind: "scene", at: i < 0 ? f.scenes.length : i + 1 } }); });
      if (key === "/") return go(() => { const c = slots.slice(0, -1).sort((a, b) => Math.abs(a.end - P.now()) - Math.abs(b.end - P.now()))[0]; if (c) selectCut(f, c.scene.id); }); if (key === "escape") return go(() => { if (s.settings) return set({ settings: false }); P.setLoop(null); set({ sel: null }); }); if ((key === "backspace" || key === "delete") && s.sel && s.sel.kind !== "cut") return go(() => (s.sel!.kind === "scene" ? removeScene(s.sel!.id) : removeSound(s.sel!)));
    };
    addEventListener("keydown", k); return () => removeEventListener("keydown", k);
  }, []);
  const files = (e: React.DragEvent) => [...e.dataTransfer.types].includes("Files"), on = job?.state === "working";
  return <div className={`app ${drop ? "dropping" : ""}`} onDragEnter={(e) => { if (files(e)) { e.preventDefault(); depth.current++; setDrop(true); } }} onDragOver={(e) => { if (files(e)) e.preventDefault(); }} onDragLeave={() => { if (--depth.current <= 0) { depth.current = 0; setDrop(false); } }} onDrop={(e) => { e.preventDefault(); depth.current = 0; setDrop(false); const f = [...e.dataTransfer.files]; /* The message box has already taken these. */ if (f.length && Date.now() - get().dropped > 200) upload(f).then((a) => a.length && toast(`${a.length} ${a.length === 1 ? "picture" : "pictures"} added`), fail); }}>
    <div className="bar" data-tauri-drag-region><div data-tauri-drag-region><Button icon={<ChevronLeft size={16} />} aria-label="All films" data-tip="All films" onClick={() => { P.reset(); void home(); }} /></div><div className="mid" data-tauri-drag-region><input className="name" aria-label="Film name" value={film.name} onChange={(e) => edit((f) => ({ ...f, name: e.target.value }), "name")} onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()} /></div><div data-tauri-drag-region><span className={`saved ${saving}`} role="status">{saving === "failed" ? "Not saved, trying again" : ""}</span><Button icon={<Settings2 size={16} />} aria-pressed={settings} aria-label="Film settings" data-tip="Film settings" onClick={() => set({ sel: null, settings: !settings })} /><Button kind="main" disabled={!film.scenes.length} data-tip="Export" data-key="⌘E" onClick={() => set({ sheet: { kind: "export" } })}>{on ? `Exporting ${Math.round((job!.done / Math.max(1, job!.total)) * 100)}%` : "Export"}</Button></div></div>
    <main className={`stage-wrap ${view === "flow" ? "wide" : ""}`}>{view === "stage" ? <Stage /> : <Flow />}<Inspector /></main>
    <Timeline />
  </div>;
}
export function Toast() { const t = use((s) => s.toast); return t && <div className={`toast ${t.bad ? "bad" : ""}`} role="status">{t.bad && <CircleAlert size={16} />}<span>{t.text}</span>{t.undo && <Button onClick={() => { undo(); set({ toast: null }); }}>Undo</Button>}{t.bad && <Button onClick={() => set({ toast: null })}>Close</Button>}</div>; }
