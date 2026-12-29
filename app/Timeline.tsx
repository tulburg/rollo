import { Blend, Blinds, Circle, Clapperboard, CreditCard, Grid3x3, Loader2, Maximize2, MoveLeft, Pause, Play, Plus, Redo2, Repeat, Rows3, ScanEye, SkipBack, Spline, SquareSplitHorizontal, Undo2, Waves, ZoomIn, ZoomOut } from "lucide-react";
import { memo, useEffect, useLayoutEffect, useMemo, useRef, useState, type PointerEvent as PE, type ReactNode, type RefObject } from "react";
import { FilmView } from "../engine/Film.tsx";
import { defOf, nameOf, TRANSITIONS } from "../engine/registry.ts";
import { bpmOf, shape } from "../engine/songs.ts";
import { layout, type Slot } from "../engine/timeline.ts";
import { SIZES, THUMB_AT, type Film, type Scene, type TransitionType } from "../shared/types.ts";
import { urlOf } from "./Home.tsx";
import { Lane, SongState } from "./Music.tsx";
import * as P from "./player.ts";
import { CLOSEST, mapOf, widest, type Map } from "./scale.ts";
import { canRedo, canUndo, get, moveScene, patchScene, redo, set, showExact, toBeat, undo, use } from "./store.ts";
import { usePic } from "./thumbs.ts";
import { Button, Tabs } from "./ui.tsx";

/** A picture of how one scene turns into the next, the same everywhere it is shown. */
export const CUT_ICON: Record<TransitionType, ReactNode> = { flow: <Spline size={16} />, zoom: <Maximize2 size={16} />, push: <MoveLeft size={16} />, slats: <Blinds size={16} />, mosaic: <Grid3x3 size={16} />, iris: <Circle size={16} />, drop: <CreditCard size={16} />, sweep: <Waves size={16} />, fade: <Blend size={16} />, cut: <SquareSplitHorizontal size={16} /> };
export const cutRange = (s: Slot): [number, number] => [Math.max(0, s.end - s.overlap - 0.9), s.end + 0.9];
export function selectCut(film: Film, id: string, play = true) { const { slots, total } = layout(film), s = slots.find((x) => x.scene.id === id); if (!s) return; set({ sel: { kind: "cut", id } }); const [a, b] = cutRange(s); if (play) P.setLoop([a, Math.min(b, total)], true); else P.seek(s.end - s.overlap / 2); }
/** Loop whatever is selected; with nothing selected, the whole film. */
export function toggleLoop() { const f = get().film!, { slots, total } = layout(f), sel = get().sel; if (P.getLoop()) return P.setLoop(null); const part = sel?.kind === "part" && shape(f)?.parts.find((x) => x.id === sel.id); if (part) return P.setLoop([part.from, part.to], true); const s = sel && slots.find((x) => x.scene.id === sel.id); P.setLoop(!s ? [0, total] : sel!.kind === "cut" ? cutRange(s) : [s.start, s.end], true); }
export const stamp = (t: number) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, "0")}.${String(Math.floor((t % 1) * 100 + 1e-6)).padStart(2, "0")}`;

function Clock() { const t = P.useTime(), film = use((s) => s.film)!; return <div className="clock">{stamp(t)} <em>/ {stamp(layout(film).total)}</em></div>; }

/** Said only when it happened, and only here. */
function Skipped() { return P.useSkipped() ? <span className="skipped" data-tip="This Mac was busy, so the preview left out some frames. The exported video has every one.">Preview skipped frames</span> : null; }

/** The scene drawing itself, for a Mac where pictures of it cannot be made. */
const Live = memo(function Live({ film, scene, at, width }: { film: Film; scene: Scene; at: number; width: number }) {
  const mini = useMemo(() => ({ ...film, scenes: [scene] }), [scene, film.theme, film.format, film.assets]), url = useMemo(() => urlOf(film), [film.id]);
  return <FilmView film={mini} t={at} url={url} width={width} still />;
}, (a, b) => a.scene === b.scene && a.at === b.at && a.width === b.width && a.film.theme === b.film.theme && a.film.format === b.film.format && a.film.assets === b.film.assets && a.film.id === b.film.id);
function Thumb({ film, scene, i, width }: { film: Film; scene: Scene; i: number; width: number }) {
  const { url, live } = usePic(film, scene, i); return live ? <Live film={film} scene={scene} at={Math.round(scene.duration * THUMB_AT[i] * 20) / 20} width={width} /> : <div className="pic" style={{ width, backgroundImage: url && `url(${url})` }} />;
}
const PIC = 124;
/** As many pictures as fit, spread over the scene. Those nearest to each place are used, so another length seldom needs a new one. */
const Strip = memo(function Strip({ film, scene, width }: { film: Film; scene: Scene; width: number }) {
  const [W, H] = SIZES[film.format], w = Math.round(PIC * (W / H)), n = Math.min(40, Math.max(1, Math.ceil(width / w))), last = THUMB_AT.length - 1;
  return <div className="film">{Array.from({ length: n }, (_, i) => <Thumb key={i} film={film} scene={scene} width={w} i={n === 1 ? 4 : Math.round((i / (n - 1)) * last)} />)}</div>;
}, (a, b) => a.scene === b.scene && Math.abs(a.width - b.width) < 1 && a.film.id === b.film.id && a.film.theme === b.film.theme && a.film.format === b.film.format && a.film.assets === b.film.assets && a.film.kit === b.film.kit);

/** The sound, drawn only around what is on screen: a whole film up close would be a picture too large to draw. */
const Wave = memo(function Wave({ width, from, to, map, lit, low }: { width: number; from: number; to: number; map: Map; /** The direction that is selected, in pixels. */ lit: [number, number] | null; /** Whether names stand above it. */ low: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null), a = Math.max(0, Math.floor(from / 3) * 3), wide = Math.max(3, Math.min(width, to) - a);
  const draw = () => { const c = ref.current, p = P.peaks; if (!c) return; const d = devicePixelRatio || 1; c.width = wide * d; const tall = low ? 30 : 52; c.height = tall * d; const x = c.getContext("2d")!; if (!p) return; const css = getComputedStyle(c), plain = css.color, on = css.getPropertyValue("--focus"); const k = p.length / Math.max(0.01, map.time(width)); for (let i = 0; i < wide; i += 3) { let m = 0; for (let j = Math.floor(map.time(a + i) * k); j < map.time(a + i + 3) * k; j++) m = Math.max(m, p[j] ?? 0); const h = Math.max(1, m * (tall - 4)); x.fillStyle = lit && a + i >= lit[0] && a + i < lit[1] ? on : plain; x.fillRect(i * d, ((tall - h) / 2) * d, 2 * d, h * d); } };
  useLayoutEffect(() => { draw(); const off = P.onWave(draw), m = matchMedia("(prefers-color-scheme:dark)"); m.addEventListener("change", draw); return () => { off(); m.removeEventListener("change", draw); }; }, [width, a, wide, map, lit?.[0], lit?.[1], low]);
  return <canvas ref={ref} className={`wave ${low ? "low" : ""}`} style={{ left: a, width: wide }} aria-hidden />;
});

/** The whole film in one line, with a frame around the part that is on screen above. */
const Whole = memo(function Whole({ film, slots, map, room, box, moved }: { film: Film; slots: Slot[]; map: Map; room: number; box: RefObject<HTMLDivElement | null>; moved: () => void }) {
  const line = useRef<HTMLDivElement>(null), frame = useRef<HTMLDivElement>(null), all = map.end + TAIL + 32, k = room / Math.max(room, all);
  useLayoutEffect(() => { const b = box.current!, f = () => { const w = line.current!.clientWidth, s = frame.current!.style; s.width = `${Math.max(24, w * k)}px`; s.transform = `translateX(${(b.scrollLeft / Math.max(1, all - room)) * (w - Math.max(24, w * k)) || 0}px)`; }; f(); b.addEventListener("scroll", f, { passive: true }); return () => b.removeEventListener("scroll", f); }, [all, room, k]);
  const grab = (e: PE<HTMLDivElement>) => {
    if (e.button) return; const el = e.currentTarget, r = el.getBoundingClientRect(), b = box.current!, fw = Math.max(24, r.width * k), go = (left: number) => { moved(); b.scrollLeft = (left / Math.max(1, r.width - fw)) * (all - room); }, f = frame.current!.getBoundingClientRect();
    const inside = e.clientX >= f.left && e.clientX <= f.right, off = inside ? e.clientX - f.left : fw / 2; if (!inside) go(e.clientX - r.left - off);
    el.setPointerCapture(e.pointerId); const mv = (x: PointerEvent) => go(x.clientX - r.left - off), up = () => { el.removeEventListener("pointermove", mv); el.removeEventListener("pointerup", up); el.removeEventListener("pointercancel", up); }; el.addEventListener("pointermove", mv); el.addEventListener("pointerup", up); el.addEventListener("pointercancel", up);
  };
  return <div className="whole" ref={line} onPointerDown={grab} aria-hidden><div className="tiny">{slots.map((s, i) => <Tiny key={s.scene.id} film={film} scene={s.scene} part={map.w[i] / Math.max(1, map.end)} />)}</div><div className="view" ref={frame} /></div>;
});
const Tiny = memo(function Tiny({ film, scene, part }: { film: Film; scene: Scene; part: number }) { const { url } = usePic(film, scene, 4); return <i style={{ flexGrow: part, backgroundImage: url && `url(${url})` }} />; }, (a, b) => a.scene === b.scene && a.part === b.part && a.film.id === b.film.id && a.film.theme === b.film.theme && a.film.format === b.film.format && a.film.kit === b.film.kit && a.film.assets === b.film.assets);

/** Room after the last scene, for the card that adds another. */
const TAIL = 152;

export function Timeline() {
  const exact = use((s) => s.exact), asking = use((s) => s.asking), film = use((s) => s.film)!, sel = use((s) => s.sel), view = use((s) => s.view), playing = P.usePlaying(), loop = P.useLoop(), { slots, total } = useMemo(() => layout(film), [film.scenes]);
  const box = useRef<HTMLDivElement>(null), head = useRef<HTMLDivElement>(null), [room, setRoom] = useState(1000), [drag, setDrag] = useState<{ i: number; x: number; to: number } | null>(null), [sizing, setSizing] = useState<{ id: string; beat: boolean } | null>(null);
  useLayoutEffect(() => { const o = new ResizeObserver(() => setRoom(box.current!.clientWidth)); o.observe(box.current!); return () => o.disconnect(); }, []);
  // The scale is only ever changed by the person. A scene made very short meanwhile is still drawn wide enough to be used.
  const least = widest(slots), [scale, setScale] = useState(0), pps = scale || least, map = useMemo(() => mapOf(slots, pps), [slots, pps]), end = map.end;
  useEffect(() => setScale(widest(layout(get().film!).slots)), [film.id]);
  const live = useRef({ pps, map, least }); live.current = { pps, map, least };
  /** The film time that must stay where it is on screen while the scale changes. */
  const pin = useRef<{ t: number; x: number } | null>(null);
  const zoomTo = (v: number, x?: number) => { const b = box.current!, k = live.current, next = Math.max(Math.min(k.least, k.pps), Math.min(CLOSEST, v)), hx = k.map.at(P.now()) + 16 - b.scrollLeft, at = x ?? (hx >= 0 && hx <= b.clientWidth ? hx : b.clientWidth / 2); pin.current = { t: k.map.time(b.scrollLeft + at - 16), x: at }; live.current = { ...k, pps: next, map: mapOf(layout(get().film!).slots, next) }; setScale(next); };
  useLayoutEffect(() => { const q = pin.current, b = box.current; pin.current = null; if (q && b) b.scrollLeft = map.at(q.t) + 16 - q.x; if (head.current) head.current.style.transform = `translateX(${map.at(P.now())}px)`; }, [map]);
  // The window follows the playhead, until the person scrolls somewhere else to look.
  const away = useRef(false), busy = useRef(false), [near, setNear] = useState<[number, number]>([0, 2]);
  useEffect(() => { let last = -1; const f = () => { const t = P.now(), x = live.current.map.at(t), b = box.current; if (head.current) head.current.style.transform = `translateX(${x}px)`; if (!b || t === last) return; last = t; const seen = x + 16 >= b.scrollLeft && x + 16 <= b.scrollLeft + b.clientWidth - (P.isPlaying() ? 40 : 0); if (seen) away.current = false; else if (!busy.current && !(P.isPlaying() && away.current)) b.scrollLeft = x + 16 - b.clientWidth * (P.isPlaying() ? 0.12 : 0.4); }; f(); return P.onTick(f); }, []);
  const look = () => { const b = box.current!, w = Math.max(1, b.clientWidth), from = Math.floor(b.scrollLeft / w * 2) / 2; setNear((o) => (o[0] === from ? o : [from, from + 1.5])); };
  useLayoutEffect(look, [pps, room]);
  useEffect(() => { const b = box.current!; const wheel = (e: WheelEvent) => { if (e.ctrlKey || e.metaKey) { e.preventDefault(); zoomTo(live.current.pps * Math.exp(-Math.max(-60, Math.min(60, e.deltaY)) * 0.01), e.clientX - b.getBoundingClientRect().left); return; } away.current = true; /* A plain mouse wheel only turns one way, so it moves the film along. */ if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) { e.preventDefault(); b.scrollLeft += e.deltaY * (e.deltaMode ? 24 : 1); } }; b.addEventListener("wheel", wheel, { passive: false }); return () => b.removeEventListener("wheel", wheel); }, []);
  const px = (e: { clientX: number }) => e.clientX - box.current!.getBoundingClientRect().left + box.current!.scrollLeft - 16, at = (e: { clientX: number }) => live.current.map.time(px(e));
  /** Follows the pointer until it lets go, once per frame, and scrolls when it is held near an end of the window. */
  const follow = (e: PE<HTMLElement>, move: (x: { clientX: number; altKey: boolean }) => void, end: (cancelled: boolean, x: { clientX: number }) => void) => {
    const el = e.currentTarget, x0 = e.clientX; let p = { clientX: e.clientX, altKey: e.altKey }, fresh = false, moved = false, raf = 0; el.setPointerCapture(e.pointerId); busy.current = true;
    const turn = () => { const b = box.current; if (b && moved) { const r = b.getBoundingClientRect(), over = p.clientX > r.right - 48 ? p.clientX - r.right + 48 : p.clientX < r.left + 48 ? p.clientX - r.left - 48 : 0; if (over) { const was = b.scrollLeft; b.scrollLeft += Math.max(-22, Math.min(22, over * 0.35)); if (b.scrollLeft !== was) fresh = true; } } if (fresh) { fresh = false; move(p); } raf = requestAnimationFrame(turn); };
    const mv = (x: PointerEvent) => { p = { clientX: x.clientX, altKey: x.altKey }; if (Math.abs(x.clientX - x0) > 2) moved = true; if (moved) fresh = true; };
    const up = (x: PointerEvent) => { cancelAnimationFrame(raf); el.removeEventListener("pointermove", mv); el.removeEventListener("pointerup", up); el.removeEventListener("pointercancel", up); if (fresh) move(p); busy.current = false; end(x.type === "pointercancel", x); };
    el.addEventListener("pointermove", mv); el.addEventListener("pointerup", up); el.addEventListener("pointercancel", up); raf = requestAnimationFrame(turn);
  };
  const scrub = (e: PE<HTMLElement>) => { if (e.button) return; const was = P.isPlaying(); P.pause(); P.seek(at(e)); follow(e, (x) => P.seek(at(x)), () => { if (was) P.play(); }); };
  const grab = (e: PE<HTMLElement>, s: Slot) => {
    if (e.button) return; const x0 = px(e), c0 = e.clientX; let moved = false, to = s.i; set({ sel: { kind: "scene", id: s.scene.id } });
    follow(e, (x) => { if (!moved && Math.abs(x.clientX - c0) < 6) return; moved = true; const p = px(x), mid = map.x[s.i] + map.w[s.i] / 2 + p - x0; /* The card itself decides, not the pointer: it lands where most of it is. */ to = map.x.findIndex((l, k) => (k < s.i ? mid < l + map.w[k] : k > s.i && mid < l)); if (to < 0) to = slots.length; if (to === s.i + 1) to = s.i; setDrag({ i: s.i, x: p - x0, to }); },
      (cancelled, x) => { setDrag(null); if (cancelled) return; if (moved) { if (to !== s.i && to !== s.i + 1) moveScene(s.scene.id, to); } else P.seek(at(x)); });
  };
  const size = (e: PE<HTMLElement>, s: Slot) => {
    if (e.button) return; e.stopPropagation(); setSizing({ id: s.scene.id, beat: false }); set({ sel: { kind: "scene", id: s.scene.id } }); P.pause(); const x0 = px(e), d0 = s.scene.duration, song = shape(film), { min, max } = defOf(s.scene);
    follow(e, (x) => { let d = d0 + (px(x) - x0) / pps, beat = false; const cut = s.start + d - s.overlap / 2; if (song && !x.altKey) { const b = song.beat, near = song.from + Math.round((cut - song.from) / b) * b; if (Math.abs(near - cut) * pps < 8) { d += near - cut; beat = true; } } const want = d; d = +Math.max(min, Math.min(max, d)).toFixed(3); if (Math.abs(want - d) > 0.001) beat = false; setSizing((o) => (o?.beat === beat ? o : { id: s.scene.id, beat })); if (d === get().film?.scenes.find((q) => q.id === s.scene.id)?.duration) return; patchScene(s.scene.id, { duration: d }, "size" + s.scene.id); P.seek(s.start + d - 0.02 - (s.overlap || 0)); },
      () => setSizing(null));
  };
  /** Where the others go while a card is held above them. */
  const aside = (k: number) => (!drag ? 0 : k > drag.i && k < drag.to ? -map.w[drag.i] : k < drag.i && k >= drag.to ? map.w[drag.i] : 0), gap = drag && (drag.to > drag.i ? (drag.to >= slots.length ? end : map.x[drag.to]) - map.w[drag.i] : map.x[drag.to]);
  const every = [1, 2, 5, 10].find((s) => s * pps > 46) ?? 15, bpm = bpmOf(film.sound.music), adding = (after: string | null) => asking?.scene && (asking.after ?? null) === after, last = slots[slots.length - 1], chosen = sel?.kind === "part" ? shape(film)?.parts.find((p) => p.id === sel.id) : undefined, lit: [number, number] | null = chosen ? [map.at(chosen.from), map.at(chosen.to)] : null;
  return <div className="time">
    <div className="ctl">
      <div><Button icon={<Undo2 size={16} />} aria-label="Undo" data-tip="Undo" data-key="⌘Z" disabled={!canUndo()} onClick={undo} /><Button icon={<Redo2 size={16} />} aria-label="Redo" data-tip="Redo" data-key="⇧⌘Z" disabled={!canRedo()} onClick={redo} /><SongState /></div>
      <div><Button icon={<SkipBack size={16} />} aria-label="Back to the start" data-tip="Back to the start" data-key="Home" onClick={() => P.seek(0)} /><Button kind="line" icon={playing ? <Pause size={16} /> : <Play size={16} />} aria-label={playing ? "Pause" : "Play"} data-tip={playing ? "Pause" : "Play"} data-key="Space" onClick={P.toggle} /><Button icon={<Repeat size={16} />} aria-pressed={!!loop} aria-label="Loop" data-tip={sel ? sel.kind === "moment" ? "Loop the film" : `Loop this ${sel.kind === "cut" ? "transition" : sel.kind === "part" ? "direction" : "scene"}` : "Loop the film"} data-key="L" onClick={toggleLoop} /><Clock /><Button icon={<ScanEye size={16} />} aria-pressed={!!exact} busy={exact === "wait"} disabled={!slots.length} aria-label="Show this frame as the video draws it" data-tip="Small things can look different while editing. This shows the frame exactly as in the video." data-key="X" onClick={() => void showExact()} /><Skipped /></div>
      <div>{bpm > 0 && <Button onClick={() => toBeat(bpm)} data-tip="Nudge scene lengths so every cut lands on a beat">Match the beat</Button>}<Button icon={<ZoomOut size={16} />} aria-label="Shorter scene cards" data-tip="Shorter scene cards" disabled={pps <= least * 1.001} onClick={() => zoomTo(pps / 1.45)} /><Button icon={<ZoomIn size={16} />} aria-label="Longer scene cards" data-tip="Longer scene cards, or pinch" disabled={pps >= CLOSEST} onClick={() => zoomTo(pps * 1.45)} /><Tabs label="View" value={view} onChange={(v) => set({ view: v })} options={[["stage", <><Clapperboard size={14} />Stage</>], ["flow", <><Rows3 size={14} />Flow</>]]} /></div>
    </div>
    <div className="tl" ref={box} onScroll={look} onPointerDown={(e) => { if (e.target === e.currentTarget || (e.target as Element).classList.contains("lane") || (e.target as Element).classList.contains("wave")) set({ sel: null }); }}>
      <div className={`lane ${drag ? "moving" : sizing ? "sizing" : ""}`} style={{ width: end + TAIL }}>
        {loop && <div className="loop" style={{ left: map.at(loop[0]), width: map.at(loop[1]) - map.at(loop[0]) }} />}
        <div className="ruler" onPointerDown={scrub}>{Array.from({ length: Math.floor(total / every) + 1 }, (_, i) => <i key={i} style={{ left: 16 + map.at(i * every) }}>{i * every}s</i>)}</div>
        {drag && gap !== null && <div className="gap" style={{ left: gap + 1, width: map.w[drag.i] - 2 }} />}
        {slots.map((s) => { const x = map.x[s.i], w = map.w[s.i] - 2, on = sel?.kind === "scene" && sel.id === s.scene.id, held = drag?.i === s.i, seen = on || (x < near[1] * room + room / 2 && x + w > near[0] * room - room / 2), move = held ? drag.x : aside(s.i);
          return <button type="button" key={s.scene.id} className={`blk ${on ? "on" : ""} ${held ? "drag" : ""}`} style={{ left: x + 1, width: w, transform: move ? `translateX(${move}px)` : undefined, zIndex: held ? 7 : on ? 3 : undefined }} aria-label={`Scene ${s.i + 1}, ${nameOf(s.scene)}, ${s.scene.duration.toFixed(1)} seconds`} aria-pressed={on} onPointerDown={(e) => grab(e, s)} onClick={(e) => { if (e.detail === 0) { set({ sel: { kind: "scene", id: s.scene.id } }); P.seek(s.start + s.scene.duration * 0.5); } }}>
            {seen && <Strip film={film} scene={s.scene} width={w} />}<div className="t"><span>{nameOf(s.scene)}</span><span>{s.scene.duration.toFixed(1)}s</span></div></button>; })}
        {!drag && slots.map((s) => { const on = sizing?.id === s.scene.id; return <div key={s.scene.id} className={`edge ${on ? "on" : ""} ${s === last ? "last" : ""}`} style={{ left: map.x[s.i] + map.w[s.i] }} aria-hidden onPointerDown={(e) => size(e, s)}><i />{on && <b>{s.scene.duration.toFixed(1)}s{sizing.beat && <span>on the beat</span>}</b>}</div>; })}
        {!drag && slots.slice(0, -1).map((s) => { const n = TRANSITIONS.find((x) => x.type === s.scene.out.type)!, on = sel?.kind === "cut" && sel.id === s.scene.id; return <button type="button" key={s.scene.id} className={`spot cut ${on ? "on" : ""}`} style={{ left: map.x[s.i] + map.w[s.i] }} data-tip={`Transition: ${n.name}`} aria-label={`Transition from ${nameOf(s.scene)} to ${nameOf(slots[s.i + 1].scene)}: ${n.name}`} aria-pressed={on} onClick={() => selectCut(film, s.scene.id)}>{CUT_ICON[s.scene.out.type]}</button>; })}
        {!drag && slots.length > 0 && [null, ...slots.slice(0, -1)].map((s) => { const x = s ? map.x[s.i] + map.w[s.i] : 4, id = s?.scene.id ?? null; return adding(id) ? <span key={id ?? "first"} className="spot add wait" style={{ left: x }} role="status" aria-label="Claude is designing a scene here"><Loader2 size={16} className="spin" /></span> : <button type="button" key={id ?? "first"} className="spot add" style={{ left: x }} data-tip={s ? "Add a scene here" : "Add a scene first"} aria-label={s ? `Add a scene after ${nameOf(s.scene)}` : "Add a scene at the start"} onClick={() => set({ sheet: { kind: "scene", at: s ? s.i + 1 : 0 } })}><Plus size={16} /></button>; })}
        <button type="button" className="plus" style={{ left: end + 12 }} data-key="A" onClick={() => set({ sheet: { kind: "scene", at: film.scenes.length } })}>{last && adding(last.scene.id) ? <Loader2 size={16} className="spin" /> : <Plus size={16} />}Add a scene</button>
        {bpm > 0 && !drag && <Lane film={film} map={map} pps={pps} px={px} follow={follow} />}
        <Wave width={Math.max(10, Math.round(end))} from={(near[0] - 0.5) * room} to={(near[1] + 0.5) * room} map={map} lit={lit} low={bpm > 0} />
        <div className="head" ref={head} />
      </div>
    </div>
    <Whole film={film} slots={slots} map={map} room={room} box={box} moved={() => { away.current = true; }} />
  </div>;
}
