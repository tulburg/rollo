/** Directing the music: the lane under the scenes, what each direction says, and where the song stands. */
import { AudioLines, ArrowUpRight, Check, Download, Loader2, Plus, Trash2, Zap } from "lucide-react";
import { memo, useEffect, useLayoutEffect, useRef, useState, type PointerEvent as PE } from "react";
import { cutsOf, direction, KINDS, kindOf, MOMENTS, moments, tie } from "../engine/directions.ts";
import { SOUND } from "../engine/score.ts";
import { MODELS, modelOf, MUSIC, shape, takeOf, wordsOf, written, type Part } from "../engine/songs.ts";
import { nameOf } from "../engine/registry.ts";
import { uid, type Direction, type Film, type Moment, type MusicId, type MusicModel } from "../shared/types.ts";
import * as P from "./player.ts";
import type { Map } from "./scale.ts";
import { api, edit, fail, flush, get, set, toast, upload, use, type Maker } from "./store.ts";
import { Button, Num, Row, Select, Sheet, Tabs } from "./ui.tsx";

const HUES = KINDS.filter((k) => k.id !== "end");
export const clock = (t: number) => `${Math.floor(t / 60)}:${(t % 60).toFixed(1).padStart(4, "0")}`;
/* ───────────── Changing the directions ───────────── */
const direct = (f: (l: Direction[], film: Film) => Direction[], key = "") => edit((film) => ({ ...film, sound: { ...film.sound, directions: f(written(film), film) } }), key);
const mark = (f: (l: Moment[], film: Film) => Moment[], key = "") => edit((film) => ({ ...film, sound: { ...film.sound, moments: f(film.sound.moments ?? [], film) } }), key);
const partOf = (film: Film, id: string) => shape(film)?.parts.find((p) => p.id === id);
function addPart(kind: string, t: number) {
  const film = get().film!, s = shape(film)!, id = uid("d"), near = s.parts.find((p) => p.kind !== "end" && Math.abs(p.from - t) < s.bar * 0.5);
  // On top of one that starts here, it takes its place.
  direct((l, f) => (near ? l.map((d) => (d.id === near.id ? { ...d, kind } : d)) : [...l, direction(f, kind, t, { id })])); set({ sel: { kind: "part", id: near?.id ?? id } });
}
function addMoment(kind: string, t: number) { const id = uid("m"); mark((l, f) => [...l, { id, kind, ...tie(f, t) }]); set({ sel: { kind: "moment", id } }); }
export function removeSound(sel: { kind: string; id: string }) {
  if (sel.kind === "moment") { mark((l) => l.filter((m) => m.id !== sel.id)); set({ sel: null }); return toast("Moment deleted", { undo: true }); }
  const l = shape(get().film!)?.parts ?? [], i = l.findIndex((p) => p.id === sel.id), next = l[i - 1] ?? l[i + 1]; if (i < 0 || l[i].kind === "end" || l.length < 3) return; direct((x) => x.filter((d) => d.id !== sel.id)); set({ sel: next ? { kind: "part", id: next.id } : null }); toast("Direction deleted", { undo: true });
}
/** Starts of several directions at once, in film time. */
const start = (to: Record<string, number>, key: string) => direct((l, f) => l.map((d) => (to[d.id] === undefined ? d : { ...d, ...tie(f, to[d.id]) })), key);
/** The place the hand meant: a cut when one is close, or else a bar, or a beat for a moment. */
function snap(film: Film, t: number, pps: number, fine = false): number { const s = shape(film)!, step = fine ? s.beat : s.bar, cut = cutsOf(film).map((c) => c.t).sort((a, b) => Math.abs(a - t) - Math.abs(b - t))[0]; return Math.abs(cut - t) * pps < 12 ? cut : Math.max(0, s.from + Math.round((t - s.from) / step) * step); }

/* ───────────── The lane ───────────── */
type Follow = (e: PE<HTMLElement>, move: (x: { clientX: number }) => void, end: (cancelled: boolean, x: { clientX: number }) => void) => void;
export const Lane = memo(function Lane({ film, map, pps, px, follow }: { film: Film; map: Map; pps: number; px: (e: { clientX: number }) => number; follow: Follow }) {
  const sel = use((s) => s.sel), s = shape(film), [spot, setSpot] = useState<number | null>(null), [open, setOpen] = useState(false), [held, setHeld] = useState(""); useEffect(() => { if (sel?.kind !== "part") { setSpot(null); setOpen(false); } }, [sel]);
  useEffect(() => { setSpot(null); setOpen(false); }, [film.sound.directions, film.sound.moments, film.scenes]);
  if (!s) return null; const parts = s.parts, time = (e: { clientX: number }) => map.time(px(e)), last = parts.length - 1;
  /** Holds a direction, or the border before it, and never lets one become shorter than a bar. */
  const hold = (e: PE<HTMLElement>, i: number, border: boolean) => {
    if (e.button) return; e.stopPropagation(); const p = parts[i], x0 = e.clientX, t0 = time(e), pair = !border && i + 1 < parts.length && parts[i + 1].kind !== "end" ? parts[i + 1] : null, before = parts[i - 1], after = parts[pair ? i + 2 : i + 1]; let moved = false; setOpen(false); set({ sel: { kind: "part", id: p.id } });
    follow(e, (x) => { if (!moved && Math.abs(x.clientX - x0) < 5) return; if (!moved) { moved = true; setSpot(null); setHeld(p.id); P.pause(); } const now = get().film!, by = map.time(px(x)) - t0;
      if (!i && pair) { const t = Math.min((after?.from ?? 1e9) - s.bar * 0.75, Math.max(s.bar * 0.75, snap(now, pair.from + by, pps))); return start({ [pair.id]: t }, "part" + p.id); }
      if (!i) return; const len = pair ? pair.from - p.from : 0, t = Math.max((before?.from ?? 0) + s.bar * 0.75, Math.min((after?.from ?? P.total()) - len - s.bar * 0.75, snap(now, p.from + by, pps))); start(pair ? { [p.id]: t, [pair.id]: t + len } : { [p.id]: t }, "part" + p.id); },
      (cancelled, x) => { setHeld(""); if (moved || cancelled) return; const t = time(x); P.seek(t); if (border || i === last) return; /* Never on its own start, where it would only replace itself. A short one still has room for a moment. */ const at = snap(film, t, pps, p.to - p.from < s.bar * 1.5); setSpot(Math.max(p.from + s.beat, Math.min(p.to - s.beat, Math.abs(at - p.from) < s.beat * 0.5 ? p.from + (p.to - p.from < s.bar * 1.5 ? s.beat : s.bar) : at))); });
  };
  const flag = (e: PE<HTMLElement>, m: Moment & { t: number }) => { if (e.button) return; e.stopPropagation(); const x0 = e.clientX, t0 = time(e); let moved = false; setOpen(false); set({ sel: { kind: "moment", id: m.id } }); follow(e, (x) => { if (!moved && Math.abs(x.clientX - x0) < 4) return; moved = true; const t = Math.max(0, Math.min(P.total() - 0.1, snap(get().film!, m.t + map.time(px(x)) - t0, pps, true))); mark((l, f) => l.map((q) => (q.id === m.id ? { ...q, ...tie(f, t) } : q)), "moment" + m.id); }, () => { if (!moved) P.seek(m.t); }); };
  return <div className={`music ${held ? "held" : ""}`}>
    {parts.map((p, i) => { const x = map.at(p.from), w = map.at(p.to) - x - 2, on = sel?.kind === "part" && sel.id === p.id; return <button type="button" key={p.id} className={`part ${on ? "on" : ""} ${p.kind}`} style={{ left: x + 1, width: Math.max(4, w) }} aria-pressed={on} aria-label={`${kindOf(p.kind).name}, from ${clock(p.from)} to ${clock(p.to)}`} onPointerDown={(e) => hold(e, i, false)} onClick={(e) => { if (e.detail === 0) { set({ sel: { kind: "part", id: p.id } }); P.seek(p.from); } }}>{w > 26 && <span>{p.kind === "drop" && <Zap size={12} />}{w > 58 && kindOf(p.kind).name}</span>}</button>; })}
    {parts.slice(1).map((p, i) => <div key={p.id} className={`rim ${held === p.id ? "on" : ""}`} style={{ left: map.at(p.from) }} aria-hidden onPointerDown={(e) => hold(e, i + 1, true)}><i /></div>)}
    {moments(film).map((m) => <button type="button" key={m.id} className={`flag ${sel?.kind === "moment" && sel.id === m.id ? "on" : ""}`} style={{ left: map.at(m.t) }} aria-label={`${nameFor(m.kind)} at ${clock(m.t)}`} onPointerDown={(e) => flag(e, m)} onClick={(e) => { if (e.detail === 0) set({ sel: { kind: "moment", id: m.id } }); }}><span>{nameFor(m.kind)}</span></button>)}
    {spot !== null && <Adder x={map.at(Math.max(0, spot))} t={Math.max(0, spot)} open={open} setOpen={setOpen} done={() => { setOpen(false); setSpot(null); }} />}
  </div>;
});
const nameFor = (kind: string) => MOMENTS.find((m) => m.id === kind)?.name ?? kind;
/** A plus where the lane was pressed. Its menu says what every choice does. */
function Adder({ x, t, open, setOpen, done }: { x: number; t: number; open: boolean; setOpen: (v: boolean) => void; done: () => void }) {
  const b = useRef<HTMLButtonElement>(null);
  return <><button type="button" ref={b} className="adder" style={{ left: x }} aria-haspopup="menu" aria-expanded={open} aria-label={`Add to the music at ${clock(t)}`} data-tip={open ? undefined : "Change the music from here"} onPointerDown={(e) => e.stopPropagation()} onClick={() => setOpen(!open)}><Plus size={16} /></button>{open && <Menu from={b} close={() => setOpen(false)} groups={[["From here on", HUES.map((k) => [k.name, k.hint, () => { addPart(k.id, t); done(); }])], ["One moment", MOMENTS.map((m) => [m.name, m.hint, () => { addMoment(m.id, t); done(); }])]]} />}</>;
}
type Group = [string, [string, string, () => void][]];
function Menu({ from, groups, close }: { from: React.RefObject<HTMLElement | null>; groups: Group[]; close: () => void }) {
  const ref = useRef<HTMLDivElement>(null), all = groups.flatMap((g) => g[1]), [on, setOn] = useState(0), [pos, setPos] = useState<{ left: number; top: number; up: boolean } | null>(null);
  useLayoutEffect(() => { const r = from.current!.getBoundingClientRect(), h = ref.current!.offsetHeight, w = ref.current!.offsetWidth, up = r.bottom + 4 + h > innerHeight - 8; setPos({ left: Math.max(8, Math.min(innerWidth - w - 8, r.left)), top: up ? Math.max(8, r.top - h - 4) : r.bottom + 4, up }); ref.current!.focus(); }, []);
  useEffect(() => { const off = (e: Event) => { if (!ref.current?.contains(e.target as Node) && !from.current?.contains(e.target as Node)) close(); }; addEventListener("pointerdown", off, true); addEventListener("resize", close); addEventListener("scroll", off, true); return () => { removeEventListener("pointerdown", off, true); removeEventListener("resize", close); removeEventListener("scroll", off, true); }; }, []);
  let i = -1; return <div className="menu notes" role="menu" tabIndex={-1} ref={ref} style={{ left: pos?.left ?? 0, top: pos?.top ?? 0, visibility: pos ? undefined : "hidden", transformOrigin: pos?.up ? "0 100%" : "0 0" }} onPointerDown={(e) => e.stopPropagation()} onKeyDown={(e) => { e.stopPropagation(); if (e.key === "Escape" || e.key === "Tab") { e.preventDefault(); close(); from.current?.focus(); } if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); setOn((on + (e.key === "ArrowDown" ? 1 : -1) + all.length) % all.length); } if (e.key === "Enter" || e.key === " ") { e.preventDefault(); all[on][2](); } }}>{groups.map(([title, l], g) => <div role="group" aria-label={title} key={title}>{groups.length > 1 && <h4>{title}</h4>}{l.map(([name, hint, go]) => { const k = ++i; return <div role="menuitem" key={name} className={k === on ? "on" : ""} onPointerEnter={() => setOn(k)} onClick={go}><b>{name}</b><span>{hint}</span></div>; })}{g < groups.length - 1 && <hr />}</div>)}</div>;
}

/* ───────────── The panels ───────────── */
const With = ({ film, at, onChange }: { film: Film; at: number; onChange: (scene: string, at: number) => void }) => { const cuts = cutsOf(film), here = tie(film, at).scene ?? cuts[0].id; return { cuts, here, pick: (v: string) => onChange(v, +(at - cuts.find((c) => c.id === v)!.t).toFixed(3)) }; };
function MovesWith({ film, scene, t, onChange }: { film: Film; scene?: string; t: number; onChange: (scene: string, at: number) => void }) { const w = With({ film, at: t, onChange }); return <Row label="Moves with"><Select label="Moves with" value={scene && w.cuts.some((c) => c.id === scene) ? scene : w.here} options={film.scenes.map((s) => [s.id, nameOf(s)] as [string, string])} onChange={w.pick} /></Row>; }
const Chips = ({ label, list, value, onChange }: { label: string; list: { id: string; name: string; hint: string }[]; value: string; onChange: (v: string) => void }) => <div className="kinds" role="radiogroup" aria-label={label}>{list.map((k) => <button type="button" role="radio" key={k.id} aria-checked={k.id === value} data-tip={k.hint} onClick={() => onChange(k.id)}>{k.name}</button>)}</div>;
export function PartPanel({ film, id }: { film: Film; id: string }) {
  const s = shape(film), i = s?.parts.findIndex((p) => p.id === id) ?? -1, plus = useRef<HTMLButtonElement>(null), [adding, setAdding] = useState(false); if (!s || i < 0) return null;
  const p: Part = s.parts[i], next = s.parts[i + 1], end = p.kind === "end", bars = Math.round((p.to - p.from) / s.bar), mine = moments(film).filter((m) => m.t >= p.from - 0.01 && m.t < p.to - 0.01), change = (x: Partial<Direction>, key = "") => direct((l) => l.map((d) => (d.id === id ? { ...d, ...x } : d)), key);
  // A build is measured back from what it leads to. Anything else is measured from where it starts.
  const long = (n: number) => { const fixed = !next || next.kind === "end" || next.kind === "drop"; fixed && i ? start({ [id]: Math.max((s.parts[i - 1]?.from ?? 0) + s.bar, p.to - n * s.bar) }, "long" + id) : next && start({ [next.id]: Math.min((s.parts[i + 2]?.from ?? P.total()) - s.bar, p.from + n * s.bar) }, "long" + id); };
  const at = () => { const t = P.now(); return t > p.from + 0.05 && t < p.to - 0.05 ? snap(film, t, 60, true) : p.from + Math.max(1, Math.floor(bars / 2)) * s.bar * (bars > 1 ? 1 : 0.5); };
  return <><header><h2>{kindOf(p.kind).name}</h2><div><span className="when">{clock(p.from)}</span>{!end && s.parts.length > 2 && <Button className="bad" icon={<Trash2 size={16} />} aria-label="Delete this direction" data-tip="Delete" data-key="⌫" onClick={() => removeSound({ kind: "part", id })} />}</div></header>
    <section>{modelOf(film) === "band" ? <p className="hint">{kindOf(p.kind).hint}.</p> : <textarea className="input say" rows={3} aria-label="What the music should do here" placeholder={`${kindOf(p.kind).hint}. Say more, and the finished song follows your words.`} value={p.say ?? ""} onChange={(e) => change({ say: e.target.value || undefined }, "say" + id)} onKeyDown={(e) => e.key === "Escape" && e.currentTarget.blur()} />}{!end && <Chips label="What the music does" list={HUES} value={p.kind} onChange={(kind) => change({ kind })} />}</section>
    <section>{!end && (i > 0 || (next && next.kind !== "end")) && <Row label="Length"><Tabs label="Length" value={String(bars)} options={[["1", "1 bar"], ["2", "2 bars"], ["4", "4 bars"]]} onChange={(v) => long(+v)} /></Row>}{i > 0 ? <MovesWith film={film} scene={p.scene} t={p.from} onChange={(scene, at) => change({ scene, at })} /> : <p className="hint">The film opens with this one.</p>}</section>
    <section><h3>Moments<button type="button" ref={plus} className="btn plain only" aria-label="Add a moment" data-tip="Add a moment" aria-haspopup="menu" aria-expanded={adding} onClick={() => setAdding(!adding)}><Plus size={16} /></button></h3>{mine.map((m) => <button type="button" key={m.id} className="input moment" onClick={() => { set({ sel: { kind: "moment", id: m.id } }); P.seek(m.t); }}><b>{nameFor(m.kind)}</b><span>{clock(m.t)}</span></button>)}{!mine.length && <p className="hint">A hit, a stop or a swell at one point in time.</p>}{adding && <Menu from={plus} close={() => setAdding(false)} groups={[["One moment", MOMENTS.map((m) => [m.name, m.hint, () => { setAdding(false); addMoment(m.id, at()); }])]]} />}</section></>;
}
export function MomentPanel({ film, id }: { film: Film; id: string }) {
  const m = moments(film).find((x) => x.id === id); if (!m) return null; const change = (x: Partial<Moment>) => mark((l) => l.map((q) => (q.id === id ? { ...q, ...x } : q)));
  return <><header><h2>{nameFor(m.kind)}</h2><div><span className="when">{clock(m.t)}</span><Button className="bad" icon={<Trash2 size={16} />} aria-label="Delete this moment" data-tip="Delete" data-key="⌫" onClick={() => removeSound({ kind: "moment", id })} /></div></header>
    <section><Chips label="What happens" list={MOMENTS} value={m.kind} onChange={(kind) => change({ kind })} /><p className="hint">{MOMENTS.find((x) => x.id === m.kind)?.hint}. Drag it on the music to move it.</p></section>
    <section><MovesWith film={film} scene={m.scene} t={m.t} onChange={(scene, at) => change({ scene, at })} /></section></>;
}
const link = (what: "site" | "license") => () => void api("music/" + what, { method: "POST" }).catch(fail);
/** The song and how loud it is next to the effects. */
export function MusicPanel({ film }: { film: Film }) {
  const file = useRef<HTMLInputElement>(null), so = (p: Partial<Film["sound"]>, key = "") => edit((f) => ({ ...f, sound: { ...f.sound, ...p } }), key), x = film.sound, own = x.music === "file", band = !own && x.music !== "none", song = band && modelOf(film) !== "band", maker = use((s) => s.maker), fits = takeOf(film), usable = (x.takes ?? []).filter((t) => fits && t.cut === fits.cut), busy = maker?.making?.state === "working" || maker?.getting?.state === "working";
  return <><section><h3>Music</h3><Row label="Style"><Select label="Music style" value={x.music} options={[...MUSIC.map((m) => [m.id, m.name] as [MusicId, string]), ["file", own ? "Your track" : "Your own track..."]]} onChange={(m) => (m === "file" && !x.file ? file.current?.click() : so({ music: m, style: undefined }))} /></Row>
      {own && <Button kind="line" onClick={() => file.current?.click()}>Change track</Button>}
      {song && <textarea className="input say" rows={3} aria-label="How the song should sound" value={x.style ?? SOUND[x.music]} onChange={(e) => so({ style: e.target.value }, "style")} onBlur={(e) => { if (!e.target.value.trim() || e.target.value === SOUND[x.music]) so({ style: undefined }, "style"); }} onKeyDown={(e) => e.key === "Escape" && e.currentTarget.blur()} />}
      {song && usable.length > 1 && <Row label="Take"><Tabs label="Take" value={x.take!} options={usable.map((t, i) => [t.id, String(i + 1)])} onChange={(take) => so({ take })} /></Row>}
      {song && maker?.able && <Button kind="line" icon={<AudioLines size={16} />} disabled={busy} onClick={() => void makeSong()}>{fits ? "Make new takes" : "Make the music"}</Button>}
      {song && maker?.able && <p className="made">Made with <button type="button" onClick={link("site")}>ACE Music</button></p>}
      <input ref={file} type="file" hidden accept="audio/*" onChange={(e) => { if (e.target.files?.length) upload(e.target.files).catch(fail); e.target.value = ""; }} /></section>
    <section><h3>Balance</h3>{x.music !== "none" && <Row label="Music"><Num label="Music volume" min={0} max={100} step={1} unit="%" value={x.musicVolume * 100} onChange={(v) => so({ musicVolume: v / 100 }, "mv")} /></Row>}
      <Row label="Effects"><Num label="Effects volume" min={0} max={100} step={1} unit="%" value={x.effects ? x.effectsVolume * 100 : 0} onChange={(v) => so({ effectsVolume: v / 100, effects: v > 0 }, "ev")} /></Row></section></>;
}

/** Who plays the music of this film, in Film settings. */
export function MusicModelPicker({ film }: { film: Film }) {
  const m = use((s) => s.maker), id = modelOf(film), g = m?.getting, of = m ? Math.round(m.size / 1e9) : 12;
  return <section><h3>Music</h3><Row label="Model"><Select label="Music model" value={id} options={MODELS.map((x) => [x.id, x.name] as [MusicModel, string])} onChange={(model) => { edit((f) => ({ ...f, sound: { ...f.sound, model } })); void watchMaker(); }} /></Row>
    {id === "band" ? <p className="hint">Plays every change at once. Nothing to download.</p> : !m ? null : !m.able ? <p className="hint">Needs a Mac with an Apple chip. Rollo’s band plays instead.</p>
    : g?.state === "working" ? <><div className="fetch"><i role="progressbar" aria-label="Download" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(g.done * 100)}><b style={{ width: `${g.done * 100}%` }} /></i><span>{Math.round(g.done * 100)}%</span></div><div className="fetch"><p className="hint">{Math.round(g.done * of)} of {of} GB{g.left ? `, ${g.left > 75 ? `about ${Math.round(g.left / 60)} min left` : "almost done"}` : ""}</p><Button onClick={stop("leave")}>Stop</Button></div></>
    : m.here ? <><p className="here"><Check size={16} className="good" />On this Mac</p><p className="made">Made with <button type="button" onClick={link("site")}>ACE Music</button></p></>
    : <><Button kind="line" icon={<Download size={16} />} onClick={() => set({ sheet: { kind: "maker" } })}>Download</Button><p className="made">{of} GB, free under <button type="button" onClick={link("license")}>$500k yearly revenue</button></p></>}</section>;
}

/* ───────────── The song ───────────── */
let polling = false;
/** Follows the music maker for as long as it is busy, and puts a finished song into its film. */
export async function watchMaker() {
  if (polling) return; polling = true; let misses = 0;
  try { for (;;) {
    let m: Maker; try { m = await api<Maker>("music"); misses = 0; } catch { if (++misses > 5) return; await new Promise((r) => setTimeout(r, 1500)); continue; }
    set({ maker: m }); const j = m.making, f = get().film;
    if (j?.state === "done" && f?.id === j.film) { edit((x) => ({ ...x, sound: { ...x.sound, takes: j.takes, take: j.best } })); set({ maker: await api<Maker>("music/heard", { method: "POST" }) }); toast(modelOf(get().film!) === "band" ? "Your song is ready. Choose ACE Music in Film settings to hear it." : takeOf(get().film!) ? "Your song is ready. The best take is playing." : "Your song is ready, but the cut has changed since.", { undo: true }); }
    if (j?.state === "failed" || j?.state === "stopped" || m.getting?.state === "failed") { const e = j?.error ?? m.getting?.error; set({ maker: await api<Maker>("music/heard", { method: "POST" }), song: null }); if (e) toast(e, { bad: true }); }
    const want = get().song; if (want && m.here && !m.getting && !j) { set({ song: null }); if (f?.id === want) await begin(); continue; }
    if (j?.state !== "working" && m.getting?.state !== "working") return; await new Promise((r) => setTimeout(r, 1000));
  } } catch (e) { fail(e); } finally { polling = false; }
}
async function begin() { await flush(); const f = get().film!; set({ maker: await api<Maker>(`films/${f.id}/music`, { body: f }) }); }
export async function makeSong() { try { const m = await api<Maker>("music"); set({ maker: m }); if (!m.here) { if (m.getting?.state !== "working") set({ sheet: { kind: "maker", song: true } }); return; } await begin(); void watchMaker(); } catch (e) { fail(e); } }
const stop = (what: "stop" | "leave") => () => { set({ song: null }); void api<Maker>("music/" + what, { method: "POST" }).then((maker) => { set({ maker }); void watchMaker(); }, fail); };
/** Where the song stands, beside undo and redo. */
export function SongState() {
  const film = use((s) => s.film)!, m = use((s) => s.maker), x = film.sound; useEffect(() => { void watchMaker(); }, [film.id]); if (!m?.able || x.music === "none" || x.music === "file" || !film.scenes.length) return null;
  const j = m.making, g = m.getting; /* With Rollo's band there is no song to make. One already on its way can still be stopped. */ if (modelOf(film) === "band" && !(j?.state === "working" && j.film === film.id)) return null; const fit = takeOf(film), left = j ? (j.left > 75 ? `about ${Math.round(j.left / 60)} min left` : "less than a minute left") : "", again = (text: string) => <><span className="soft">{text}</span><Button kind="line" icon={<AudioLines size={16} />} onClick={() => void makeSong()}>Make it again</Button></>;
  return <div className="song" role="status">{j?.state === "working" ? j.film === film.id ? <><Loader2 size={16} className="spin" /><b>{j.say}</b><span className="soft">{left}</span><Button onClick={stop("stop")}>Stop</Button></> : <span className="soft">Making the music of another film</span>
    : g?.state === "working" ? <><Loader2 size={16} className="spin" /><b>Getting ACE Music</b><span className="soft">{Math.round(g.done * 100)}%</span><Button onClick={stop("leave")}>Stop</Button></>
    : fit ? fit.words !== wordsOf(film) ? again("Your words changed") : <><Check size={16} className="good" /><span className="soft">Music fits this cut</span></> : x.takes?.length ? again("Cut changed. Playing the sketch") : <><span className="soft">Sketch music</span><Button kind="line" icon={<AudioLines size={16} />} onClick={() => void makeSong()}>Make the music</Button></>}</div>;
}
/** Asked once, before anything is downloaded. */
export function GetMaker({ close, song }: { close: () => void; /** Opened by Make the music, so the song follows. */ song?: boolean }) {
  const m = use((s) => s.maker)!, gb = (n: number) => `${Math.round(n / 1e9)} GB`, room = m.free > m.size * 1.15, go = async () => { try { set({ maker: await api<Maker>("music/get", { method: "POST" }), song: song ? get().film?.id ?? null : null }); close(); void watchMaker(); } catch (e) { fail(e); } };
  return <Sheet title="Get ACE Music" sub="Once for this Mac" width={440} onClose={close} foot={<><Button kind="main" disabled={!room} onClick={() => void go()}>Download</Button><Button onClick={close}>Not now</Button></>}><div className="get"><p>Rollo makes music on this Mac with <button type="button" className="link" onClick={link("site")}>ACE Music</button>. Nothing about your film is sent anywhere.</p>
    <Row label="Download"><span>{gb(m.size)}, about 20 minutes</span></Row><Row label="Free space"><span className={room ? "" : "bad"}>{gb(m.free)}{room ? "" : ", which is not enough"}</span></Row><Row label="License"><button type="button" className="link" onClick={link("license")}>Free under $500k yearly revenue<ArrowUpRight size={14} /></button></Row></div></Sheet>;
}
