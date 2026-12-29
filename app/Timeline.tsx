import { AlignHorizontalSpaceAround, Blinds, Circle, Clapperboard, CreditCard, Grid3x3, Maximize2, MoveLeft, Pause, Play, Plus, Redo2, Repeat, Rows3, Scissors, SkipBack, Spline, Sun, Undo2, Waves, Loader2, ScanEye } from "lucide-react";
import { memo, useEffect, useLayoutEffect, useMemo, useRef, useState, type PointerEvent as PE, type ReactNode } from "react";
import { FilmView } from "../engine/Film.tsx";
import { defOf, nameOf, TRANSITIONS } from "../engine/registry.ts";
import { bpmOf, dropScene, tempoOf } from "../engine/songs.ts";
import { layout, type Slot } from "../engine/timeline.ts";
import { SIZES, type Film, type Scene, type TransitionType } from "../shared/types.ts";
import { urlOf } from "./Home.tsx";
import * as P from "./player.ts";
import { canRedo, canUndo, get, moveScene, patchScene, redo, set, showExact, toBeat, undo, use } from "./store.ts";
import { Button, Tabs } from "./ui.tsx";

export const CUT_ICON: Record<TransitionType, ReactNode> = { flow: <Waves size={13} />, zoom: <Maximize2 size={13} />, push: <MoveLeft size={13} />, slats: <Blinds size={13} />, mosaic: <Grid3x3 size={13} />, iris: <Circle size={13} />, drop: <CreditCard size={13} />, sweep: <Sun size={13} />, fade: <AlignHorizontalSpaceAround size={13} />, cut: <Scissors size={13} /> };
export const cutRange = (s: Slot): [number, number] => [Math.max(0, s.end - s.overlap - 0.9), s.end + 0.9];
export function selectCut(film: Film, id: string, play = true) { const { slots, total } = layout(film), s = slots.find((x) => x.scene.id === id); if (!s) return; set({ sel: { kind: "cut", id } }); const [a, b] = cutRange(s); if (play) P.setLoop([a, Math.min(b, total)], true); else P.seek(s.end - s.overlap / 2); }
/** Loop whatever is selected; with nothing selected, the whole film. */
export function toggleLoop() { const f = get().film!, { slots, total } = layout(f), sel = get().sel; if (P.getLoop()) return P.setLoop(null); const s = sel && slots.find((x) => x.scene.id === sel.id); P.setLoop(!s ? [0, total] : sel!.kind === "cut" ? cutRange(s) : [s.start, s.end], true); }
export const stamp = (t: number) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, "0")}.${String(Math.floor((t % 1) * 100 + 1e-6)).padStart(2, "0")}`;

function Clock() { const t = P.useTime(), film = use((s) => s.film)!; return <div className="clock">{stamp(t)} <em>/ {stamp(layout(film).total)}</em></div>; }

/** Said only when it happened, and only here. */
function Skipped() { return P.useSkipped() ? <span className="skipped" data-tip="This Mac was busy, so the preview left out some frames. The exported video has every one.">Preview skipped frames</span> : null; }

/** Each thumbnail draws only its own scene, so an edit repaints one block and not the whole row. */
const Thumb = memo(function Thumb({ film, scene, at, width }: { film: Film; scene: Scene; at: number; width: number }) {
  const mini = useMemo(() => ({ ...film, scenes: [scene] }), [scene, film.theme, film.format, film.assets]), url = useMemo(() => urlOf(film), [film.id]);
  return <FilmView film={mini} t={at} url={url} width={width} still />;
}, (a, b) => a.scene === b.scene && a.at === b.at && a.width === b.width && a.film.theme === b.film.theme && a.film.format === b.film.format && a.film.assets === b.film.assets && a.film.id === b.film.id);
const Strip = memo(function Strip({ film, scene, width }: { film: Film; scene: Scene; width: number }) {
  const [W, H] = SIZES[film.format], w = Math.round(56 * (W / H)), n = Math.min(8, Math.max(1, Math.ceil(width / w)));
  return <div className="film">{Array.from({ length: n }, (_, i) => <Thumb key={i} film={film} scene={scene} width={w} at={Math.round(scene.duration * (n === 1 ? 0.6 : 0.22 + (0.72 * i) / n) * 20) / 20} />)}</div>;
}, (a, b) => a.scene === b.scene && Math.abs(a.width - b.width) < 1 && a.film.theme === b.film.theme && a.film.format === b.film.format && a.film.assets === b.film.assets);

function Wave({ width }: { width: number }) {
  const ref = useRef<HTMLCanvasElement>(null), draw = () => { const c = ref.current, p = P.peaks; if (!c) return; const d = devicePixelRatio || 1; c.width = width * d; c.height = 32 * d; const x = c.getContext("2d")!; if (!p) return; x.fillStyle = getComputedStyle(c).color; const n = Math.floor(width / 3); for (let i = 0; i < n; i++) { let m = 0; for (let j = Math.floor((i / n) * p.length); j < ((i + 1) / n) * p.length; j++) m = Math.max(m, p[j]); const h = Math.max(1, m * 30); x.fillRect(i * 3 * d, (16 - h / 2) * d, 2 * d, h * d); } };
  useEffect(() => { draw(); const off = P.onWave(draw), m = matchMedia("(prefers-color-scheme:dark)"); m.addEventListener("change", draw); return () => { off(); m.removeEventListener("change", draw); }; });
  return <canvas ref={ref} className="wave" style={{ width }} aria-hidden />;
}

export function Timeline() {
  const exact = use((s) => s.exact), asking = use((s) => s.asking), film = use((s) => s.film)!, sel = use((s) => s.sel), view = use((s) => s.view), playing = P.usePlaying(), loop = P.useLoop(), { slots, total } = useMemo(() => layout(film), [film.scenes]);
  const box = useRef<HTMLDivElement>(null), head = useRef<HTMLDivElement>(null), [room, setRoom] = useState(1000), [zoom, setZoom] = useState(1), [drag, setDrag] = useState<{ id: string; x: number; to: number } | null>(null), [sizing, setSizing] = useState("");
  useLayoutEffect(() => { const o = new ResizeObserver(() => setRoom(box.current!.clientWidth)); o.observe(box.current!); return () => o.disconnect(); }, []);
  // The scale holds still while an edge is dragged; otherwise the edge would run from the pointer.
  const held = useRef(0), fitted = (room - 32 - 44) / Math.max(4, total), pps = (sizing ? held.current : fitted) * zoom;
  const live = useRef(pps); live.current = pps;
  useEffect(() => { const f = () => { const x = P.now() * live.current; if (head.current) head.current.style.transform = `translateX(${x}px)`; const b = box.current; if (b && P.isPlaying() && b.scrollWidth > b.clientWidth && (x + 16 < b.scrollLeft || x + 16 > b.scrollLeft + b.clientWidth - 60)) b.scrollLeft = x - 60; }; f(); return P.onTick(f); }, []);
  useLayoutEffect(() => { if (head.current) head.current.style.transform = `translateX(${P.now() * pps}px)`; }, [pps]);
  const at = (e: { clientX: number }) => (e.clientX - box.current!.getBoundingClientRect().left + box.current!.scrollLeft - 16) / pps;
  const scrub = (e: PE<HTMLElement>) => { if (e.button) return; const was = P.isPlaying(); P.pause(); P.seek(at(e)); const el = e.currentTarget; el.setPointerCapture(e.pointerId); const mv = (x: PointerEvent) => P.seek(at(x)), up = () => { el.removeEventListener("pointermove", mv); if (was) P.play(); }; el.addEventListener("pointermove", mv); el.addEventListener("pointerup", up, { once: true }); el.addEventListener("pointercancel", up, { once: true }); };
  const grab = (e: PE<HTMLElement>, s: Slot) => {
    if (e.button) return; const x0 = e.clientX, el = e.currentTarget; let moved = false, to = s.i; el.setPointerCapture(e.pointerId);
    const mv = (x: PointerEvent) => { if (!moved && Math.abs(x.clientX - x0) < 6) return; moved = true; const t = at(x); to = slots.findIndex((q) => t < (q.start + q.end - q.overlap) / 2); if (to < 0) to = slots.length; setDrag({ id: s.scene.id, x: x.clientX - x0, to }); };
    const done = (x: PointerEvent) => { el.removeEventListener("pointermove", mv); setDrag(null); if (x.type === "pointercancel") return; if (moved) { if (to !== s.i && to !== s.i + 1) moveScene(s.scene.id, to); } else P.seek(at(x)); };
    set({ sel: { kind: "scene", id: s.scene.id } }); el.addEventListener("pointermove", mv); el.addEventListener("pointerup", done, { once: true }); el.addEventListener("pointercancel", done, { once: true });
  };
  const size = (e: PE<HTMLElement>, s: Slot) => {
    e.stopPropagation(); held.current = fitted; setSizing(s.scene.id); set({ sel: { kind: "scene", id: s.scene.id } }); const el = e.currentTarget, x0 = e.clientX, d0 = s.scene.duration, k = pps, bpm = tempoOf(film), min = defOf(s.scene).min; el.setPointerCapture(e.pointerId); P.pause();
    const mv = (x: PointerEvent) => { let d = d0 + (x.clientX - x0) / k; const cut = s.start + d - s.overlap / 2; if (bpm && !x.altKey) { const b = 60 / bpm, near = Math.round(cut / b) * b; if (Math.abs(near - cut) * k < 5) d += near - cut; } d = Math.max(min, Math.min(defOf(s.scene).max, Math.round(d * 60) / 60)); patchScene(s.scene.id, { duration: +d.toFixed(3) }, "size" + s.scene.id); P.seek(s.start + d - 0.02 - (s.overlap || 0)); };
    const up = () => { el.removeEventListener("pointermove", mv); setSizing(""); }; el.addEventListener("pointermove", mv); el.addEventListener("pointerup", up, { once: true }); el.addEventListener("pointercancel", up, { once: true });
  };
  const wheel = (e: React.WheelEvent) => { if (!e.ctrlKey && !e.metaKey) return; setZoom((z) => Math.min(8, Math.max(1, z * Math.exp(-e.deltaY * 0.01)))); };
  const every = [1, 2, 5, 10].find((s) => s * pps > 46) ?? 15, end = total * pps, bpm = bpmOf(film.sound.music);
  return <div className="time">
    <div className="ctl">
      <div><Button icon={<Undo2 size={16} />} aria-label="Undo" data-tip="Undo" data-key="⌘Z" disabled={!canUndo()} onClick={undo} /><Button icon={<Redo2 size={16} />} aria-label="Redo" data-tip="Redo" data-key="⇧⌘Z" disabled={!canRedo()} onClick={redo} /></div>
      <div><Button icon={<SkipBack size={16} />} aria-label="Back to the start" data-tip="Back to the start" data-key="Home" onClick={() => P.seek(0)} /><Button kind="line" icon={playing ? <Pause size={16} /> : <Play size={16} />} aria-label={playing ? "Pause" : "Play"} data-tip={playing ? "Pause" : "Play"} data-key="Space" onClick={P.toggle} /><Button icon={<Repeat size={16} />} aria-pressed={!!loop} aria-label="Loop" data-tip={sel ? `Loop this ${sel.kind}` : "Loop the film"} data-key="L" onClick={toggleLoop} /><Clock /><Button icon={<ScanEye size={16} />} aria-pressed={!!exact} busy={exact === "wait"} disabled={!slots.length} aria-label="Show this frame as the video draws it" data-tip="Small things can look different while editing. This shows the frame exactly as in the video." data-key="X" onClick={() => void showExact()} /><Skipped /></div>
      <div>{bpm > 0 && <Button onClick={() => toBeat(bpm)} data-tip="Nudge scene lengths so every cut lands on a beat">Match the beat</Button>}<Tabs label="View" value={view} onChange={(v) => set({ view: v })} options={[["stage", <><Clapperboard size={14} />Stage</>], ["flow", <><Rows3 size={14} />Flow</>]]} /></div>
    </div>
    <div className="tl" ref={box} onWheel={wheel} onPointerDown={(e) => { if (e.target === e.currentTarget || (e.target as Element).classList.contains("lane") || (e.target as Element).classList.contains("wave")) set({ sel: null }); }}>
      <div className="lane" style={{ width: end + 44 }}>
        {loop && <div className="loop" style={{ left: loop[0] * pps, width: (loop[1] - loop[0]) * pps }} />}
        <div className="ruler" onPointerDown={scrub}>{Array.from({ length: Math.floor(total / every) + 1 }, (_, i) => <i key={i} style={{ left: 16 + i * every * pps }}>{i * every}s</i>)}</div>
        {slots.map((s) => { const x = s.start + (s.i ? slots[s.i - 1].overlap / 2 : 0), w = (s.end - s.overlap / 2 - x) * pps - 2, on = sel?.kind === "scene" && sel.id === s.scene.id;
          return <button type="button" key={s.scene.id} className={`blk ${on ? "on" : ""} ${drag?.id === s.scene.id ? "drag" : ""}`} style={{ left: x * pps + 1, width: w, transform: drag?.id === s.scene.id ? `translateX(${drag.x}px)` : undefined, zIndex: drag?.id === s.scene.id ? 7 : on ? 3 : undefined }} aria-label={`Scene ${s.i + 1}, ${nameOf(s.scene)}, ${s.scene.duration.toFixed(1)} seconds`} aria-pressed={on} onPointerDown={(e) => grab(e, s)} onClick={(e) => { if (e.detail === 0) { set({ sel: { kind: "scene", id: s.scene.id } }); P.seek(s.start + s.scene.duration * 0.5); } }}>
            <Strip film={film} scene={s.scene} width={w} /><div className="t"><span>{nameOf(s.scene)}</span>{w > 84 && <span>{s.scene.duration.toFixed(1)}s</span>}</div></button>; })}
        {slots.map((s) => <div key={s.scene.id} className={`edge ${sizing === s.scene.id ? "on" : ""}`} style={{ left: (s.end - s.overlap / 2) * pps - (s.i < slots.length - 1 ? 9 : 0) }} onPointerDown={(e) => size(e, s)} />)}
        {slots.slice(0, -1).map((s) => { const n = TRANSITIONS.find((x) => x.type === s.scene.out.type)!, on = sel?.kind === "cut" && sel.id === s.scene.id; return <button type="button" key={s.scene.id} className={`cut ${on ? "on" : ""}`} style={{ left: (s.end - s.overlap / 2) * pps }} data-tip={`${n.name} into ${nameOf(slots[s.i + 1].scene)}`} aria-label={`Cut ${s.i + 1}: ${n.name}`} aria-pressed={on} onClick={() => selectCut(film, s.scene.id)}>{CUT_ICON[s.scene.out.type]}</button>; })}
        {[null, ...slots.slice(0, -1)].map((s) => { const x = s ? (s.end - s.overlap / 2) * pps : 0, busy = asking?.scene && (asking.after ?? null) === (s?.scene.id ?? null); if (!s && !slots.length) return null; return busy ? <span key={s?.scene.id ?? "first"} className="add on" style={{ left: x }} role="status" aria-label="Claude is designing a scene here"><Loader2 size={12} className="spin" /></span> : <button type="button" key={s?.scene.id ?? "first"} className="add" style={{ left: x }} data-tip={s ? "Add a scene here" : "Add a scene first"} aria-label={s ? `Add a scene after ${nameOf(s.scene)}` : "Add a scene at the start"} onClick={() => set({ sheet: { kind: "scene", at: s ? s.i + 1 : 0 } })}><Plus size={12} /></button>; })}
        {drag && <div className="ins" style={{ left: drag.to >= slots.length ? end : slots[drag.to].start * pps }} />}
        <button type="button" className="plus" style={{ left: end + 8 }} aria-label="Add a scene" data-tip="Add a scene" data-key="A" onClick={() => set({ sheet: { kind: "scene", at: film.scenes.length } })}>{asking?.scene && slots.length > 0 && asking.after === slots[slots.length - 1].scene.id ? <Loader2 size={16} className="spin" /> : <Plus size={16} />}</button>
        {(() => { const id = bpm > 0 && dropScene(film), d = id && slots.find((s) => s.scene.id === id); return d ? <span className="dropped" style={{ left: d.start * pps }} data-tip={`The music drops on ${nameOf(d.scene)}`}>Drop</span> : null; })()}
        <Wave width={Math.max(10, Math.round(end))} />
        <div className="head" ref={head} />
      </div>
    </div>
  </div>;
}
