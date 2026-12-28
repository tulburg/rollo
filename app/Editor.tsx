import { ArrowUp, ChevronLeft, CircleAlert, Eye, Loader2, Plus, Sparkle } from "lucide-react";
import { Component, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { FilmView } from "../engine/Film.tsx";
import { nameOf, TRANSITIONS } from "../engine/registry.ts";
import { layout } from "../engine/timeline.ts";
import { SIZES } from "../shared/types.ts";
import { urlOf } from "./Home.tsx";
import { Inspector } from "./Inspector.tsx";
import * as P from "./player.ts";
import { askClaude, copyScene, edit, fail, flush, get, home, redo, removeScene, set, setCut, showExact, toast, undo, upload, use } from "./store.ts";
import { NewScene } from "./Sheets.tsx";
import { selectCut, Timeline, toggleLoop } from "./Timeline.tsx";
import { Button, Select } from "./ui.tsx";

export class Catch extends Component<{ children: ReactNode; reset?: unknown }, { e: Error | null }> {
  state = { e: null as Error | null }; static getDerivedStateFromError(e: Error) { return { e }; }
  componentDidUpdate(p: { reset?: unknown }) { if (this.state.e && p.reset !== this.props.reset) this.setState({ e: null }); }
  render() { return this.state.e ? <div className="oops">This could not be drawn: {this.state.e.message}. Undo the last change to get it back.</div> : this.props.children; }
}
function Stage() {
  const film = use((s) => s.film)!, t = P.useTime(), playing = P.usePlaying(), box = useRef<HTMLDivElement>(null), [r, set2] = useState([800, 450]), [W, H] = SIZES[film.format], url = useMemo(() => urlOf(film), [film.id]), total = layout(film).total;
  useLayoutEffect(() => { const o = new ResizeObserver(() => set2([box.current!.clientWidth, box.current!.clientHeight])); o.observe(box.current!); return () => o.disconnect(); }, []);
  const w = Math.floor(Math.min(r[0] - 40, (r[1] - 40) * (W / H)));
  const exact = use((s) => s.exact); useEffect(() => { if (get().exact) set({ exact: null }); }, [t, film, playing]); useEffect(() => () => { if (exact?.startsWith("blob:")) URL.revokeObjectURL(exact); }, [exact]);
  // Every scene is built once, a little at a time while nothing plays, so playback never has to stop to build one.
  const [keep, setKeep] = useState<ReadonlySet<string>>(new Set()), ids = film.scenes.map((s) => s.id).join();
  useEffect(() => { const left = ids.split(",").filter((id) => !keep.has(id)); if (!left.length) return; const t = setTimeout(() => setKeep(new Set([...keep, left[0]])), playing ? 400 : 60); return () => clearTimeout(t); }, [ids, keep, playing]);
  const hit = (e: React.MouseEvent) => {
    const el = ((e.nativeEvent.composedPath()[0] as Element).closest?.("[data-f]") ?? null) as HTMLElement | null, { slots } = layout(film), now = P.now(), at = slots.filter((s) => now >= s.start && now < s.end + 0.001).pop(); if (!at) return;
    P.pause(); set({ sel: { kind: "scene", id: at.scene.id } });
    if (el) requestAnimationFrame(() => { const f = document.querySelector<HTMLInputElement>(`[data-field="${el.dataset.f}"]`); f?.focus(); f?.select(); });
  };
  if (!film.scenes.length) return <div className="stage first" ref={box}><div><h2>What happens first?</h2><NewScene at={0} first /></div></div>;
  return <div className={`stage ${playing ? "playing" : ""}`} ref={box} onClick={(e) => { if (e.target === e.currentTarget) set({ sel: null }); }}>
    {w > 60 && <div className="screen" onClick={hit}><Catch reset={film}><FilmView film={film} t={Math.min(t, total - 0.001)} url={url} width={w} live={playing} keep={keep} /></Catch>{exact && exact !== "wait" && <><img className="exact" src={exact} alt="This frame as the video draws it" /><span className="exactly">As in the video</span></>}</div>}
  </div>;
}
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
function Ask() {
  const asking = use((s) => s.asking), sel = use((s) => s.sel), [text, setText] = useState(""), [sec, setSec] = useState(0);
  useEffect(() => { if (!asking) return; const f = () => setSec(Math.floor((Date.now() - asking.since) / 1000)); f(); const t = setInterval(f, 1000); return () => clearInterval(t); }, [asking?.since]);
  const go = async (kind: "direct" | "review") => { const ask = text.trim(); if (kind === "direct" && !ask) return; if (await askClaude(ask, sel?.kind === "scene" ? sel.id : undefined, kind)) setText(""); };
  return <form className="ask" onSubmit={(e) => { e.preventDefault(); void go("direct"); }}>{asking ? <Loader2 size={16} className="spin" /> : <Sparkle size={16} />}<input id="ask" className="input" disabled={!!asking} placeholder={asking ? `${asking.say}, ${sec < 60 ? `${sec}s` : `${Math.floor(sec / 60)}m ${sec % 60}s`}` : "Ask Claude to change this film"} aria-label="Ask Claude to change this film" value={asking ? "" : text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === "Escape") e.currentTarget.blur(); }} />
    {!asking && (text.trim() ? <Button icon={<ArrowUp size={16} />} type="submit" aria-label="Send" /> : <Button icon={<Eye size={16} />} aria-label="Have Claude watch it and improve it" data-tip="Have Claude watch the film and improve it" onClick={() => go("review")} />)}</form>;
}
export function Editor() {
  const film = use((s) => s.film)!, view = use((s) => s.view), saving = use((s) => s.saving), job = use((s) => s.job), [drop, setDrop] = useState(false), depth = useRef(0);
  useEffect(() => { P.reset(); }, [film.id]);
  // Large screens are decoded up front, so playback never waits for one.
  useEffect(() => { const url = urlOf(film), held = film.assets.filter((x) => x.kind === "image").map((x) => { const i = new Image(); i.src = url(x); i.decode().catch(() => {}); return i; }); return () => { held.length = 0; }; }, [film.id, film.assets.length]);
  useEffect(() => { P.prepare(film); if (P.now() > P.total()) P.seek(P.total()); }, [film]);
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement, typing = el.matches?.("input:not([type=range]),textarea"), m = e.metaKey || e.ctrlKey, s = get(); if (s.sheet) return;
      const f = s.film!, { slots, total } = layout(f), key = e.key.toLowerCase(), go = (fn: () => void) => { e.preventDefault(); fn(); };
      if (m && key === "z") { if (typing && !e.shiftKey && (el as HTMLInputElement).id === "ask") return; return go(e.shiftKey ? redo : undo); } if (m && key === "e") return go(() => f.scenes.length && set({ sheet: { kind: "export" } })); if (m && key === "k") return go(() => document.getElementById("ask")?.focus()); if (typing) { if (key === "escape") el.blur(); return; }
      if (m && key === "d" && s.sel?.kind === "scene") return go(() => copyScene(s.sel!.id)); if (m || e.altKey) return;
      if (key === " ") return go(() => { el.blur?.(); P.toggle(); }); if (el.matches?.("input[type=range],[role=listbox]") && key.startsWith("arrow")) return;
      if (key === "arrowleft" || key === "arrowright") return go(() => P.step((key === "arrowleft" ? -1 : 1) * (e.shiftKey ? 10 : 1)));
      if (key === "arrowup" || key === "arrowdown") return go(() => { const marks = [0, ...slots.slice(0, -1).map((q) => q.end - q.overlap / 2), total], t = P.now(); P.pause(); P.seek(key === "arrowup" ? [...marks].reverse().find((x) => x < t - 0.02) ?? 0 : marks.find((x) => x > t + 0.02) ?? total); });
      if (key === "home") return go(() => P.seek(0)); if (key === "end") return go(() => P.seek(total)); if (key === "l") return go(toggleLoop); if (key === "x") return go(() => void showExact()); if (key === "a") return go(() => { const i = f.scenes.findIndex((q) => q.id === s.sel?.id); set({ sheet: { kind: "scene", at: i < 0 ? f.scenes.length : i + 1 } }); });
      if (key === "/") return go(() => { const c = slots.slice(0, -1).sort((a, b) => Math.abs(a.end - P.now()) - Math.abs(b.end - P.now()))[0]; if (c) selectCut(f, c.scene.id); }); if (key === "escape") return go(() => { P.setLoop(null); set({ sel: null }); }); if ((key === "backspace" || key === "delete") && s.sel?.kind === "scene") return go(() => removeScene(s.sel!.id));
    };
    addEventListener("keydown", k); return () => removeEventListener("keydown", k);
  }, []);
  const files = (e: React.DragEvent) => [...e.dataTransfer.types].includes("Files"), on = job?.state === "working";
  return <div className={`app ${drop ? "dropping" : ""}`} onDragEnter={(e) => { if (files(e)) { e.preventDefault(); depth.current++; setDrop(true); } }} onDragOver={(e) => { if (files(e)) e.preventDefault(); }} onDragLeave={() => { if (--depth.current <= 0) { depth.current = 0; setDrop(false); } }} onDrop={(e) => { e.preventDefault(); depth.current = 0; setDrop(false); const f = [...e.dataTransfer.files]; if (f.length) upload(f).then((a) => a.length && toast(`${a.length} ${a.length === 1 ? "picture" : "pictures"} added`), fail); }}>
    <div className="bar" data-tauri-drag-region><div data-tauri-drag-region><Button icon={<ChevronLeft size={16} />} aria-label="All films" data-tip="All films" onClick={() => { P.reset(); void home(); }} /><input className="name" aria-label="Film name" value={film.name} onChange={(e) => edit((f) => ({ ...f, name: e.target.value }), "name")} onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()} /><span className={`saved ${saving}`} role="status">{saving === "saving" ? "Saving" : saving === "failed" ? "Not saved, trying again" : ""}</span></div><Ask /><div data-tauri-drag-region><Button kind="main" disabled={!film.scenes.length} data-tip="Export" data-key="⌘E" onClick={() => set({ sheet: { kind: "export" } })}>{on ? `Exporting ${Math.round((job!.done / Math.max(1, job!.total)) * 100)}%` : "Export"}</Button></div></div>
    <main className="stage-wrap" style={{ position: "relative", minWidth: 0, minHeight: 0, display: "grid" }}>{view === "stage" ? <Stage /> : <Flow />}</main>
    <Inspector /><Timeline />
  </div>;
}
export function Toast() { const t = use((s) => s.toast); return t && <div className={`toast ${t.bad ? "bad" : ""}`} role="status">{t.bad && <CircleAlert size={16} />}<span>{t.text}</span>{t.undo && <Button onClick={() => { undo(); set({ toast: null }); }}>Undo</Button>}{t.bad && <Button onClick={() => set({ toast: null })}>Close</Button>}</div>; }
