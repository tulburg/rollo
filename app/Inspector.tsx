import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Copy, ImagePlus, Plus, Trash2, X } from "lucide-react";
import { useEffect, useRef } from "react";
import { defOf, fieldsOf, isOwn, nameOf, TRANSITIONS, type Field } from "../engine/registry.ts";
import { FONTS } from "../engine/theme.ts";
import { SIZES, type Asset, type Backdrop, type Film, type FontId, type Format, type Scene, type Tone } from "../shared/types.ts";
import { urlOf } from "./Home.tsx";
import { Message } from "./Message.tsx";
import { MomentPanel, MusicModelPicker, MusicPanel, PartPanel } from "./Music.tsx";
import { copyScene, edit, patchProps, patchScene, removeScene, set, setCut, use } from "./store.ts";
import { CUT_ICON, selectCut } from "./Timeline.tsx";
import { Button, Num, Row, Select, Switch, Tabs } from "./ui.tsx";

const pickAsset = (done: (a: Asset) => void, icon = false) => set({ sheet: { kind: "media", pick: done, icon } });
export function Thumb({ a, film }: { a?: Asset; film: Film }) { if (!a) return <span className="thumb" />; const u = urlOf(film)(a); return a.kind === "video" ? <video className="thumb" src={u} muted preload="metadata" /> : <img className={`thumb ${a.icon ? "icon" : ""}`} src={u} alt="" />; }

/** A picture the scene shows. Its words are edited in the preview itself. */
function PicRow({ film, scene, f }: { film: Film; scene: Scene; f: Field }) {
  const a = film.assets.find((x) => x.id === scene.props[f.k]);
  return <button type="button" className="pick" aria-label={`${f.label}: ${a ? a.name : "no picture"}`} onClick={() => pickAsset((x) => patchProps(scene.id, { [f.k]: x.id }))}>{a ? <Thumb a={a} film={film} /> : <span className="thumb none"><ImagePlus size={16} /></span>}<span>{f.label}</span></button>;
}
const Title = ({ children, acts }: { children: React.ReactNode; acts?: React.ReactNode }) => <header><h2>{children}</h2>{acts && <div>{acts}</div>}</header>;
const TONES: [Tone, string][] = [["light", "Light"], ["dark", "Dark"], ["accent", "Color"]];
function ScenePanel({ film, scene }: { film: Film; scene: Scene }) {
  const def = defOf(scene), pics = fieldsOf(scene).filter((f) => f.type === "asset");
  return <><Title acts={<><Button icon={<Copy size={16} />} aria-label="Duplicate scene" data-tip="Duplicate" data-key="⌘D" onClick={() => copyScene(scene.id)} /><Button className="bad" icon={<Trash2 size={16} />} aria-label="Delete scene" data-tip="Delete" data-key="⌫" onClick={() => removeScene(scene.id)} /></>}>{nameOf(scene)}</Title>
    <section><Message scene={scene.id} /></section>
    <section><Row label="Length"><Num label="Length" min={def.min} max={def.max} value={scene.duration} onChange={(d) => patchScene(scene.id, { duration: d }, "len" + scene.id)} /></Row><Row label="Background"><Tabs label="Background" value={scene.tone} options={TONES} onChange={(tone) => patchScene(scene.id, { tone })} /></Row></section>
    {pics.length > 0 && <section><h3>Pictures</h3>{pics.map((f) => <PicRow key={scene.id + f.k} film={film} scene={scene} f={f} />)}</section>}</>;
}
function CutPanel({ film, scene }: { film: Film; scene: Scene }) {
  const i = film.scenes.findIndex((s) => s.id === scene.id), next = film.scenes[i + 1], tr = TRANSITIONS.find((x) => x.type === scene.out.type)!; useEffect(() => () => set({ trial: null }), []);
  if (!next) return null; const max = Math.min(2, scene.duration * 0.45, next.duration * 0.45), choose = (type: string, duration: number) => { set({ trial: null }); setCut(scene.id, type); requestAnimationFrame(() => { const f = { ...film, scenes: film.scenes.map((s) => (s.id === scene.id ? { ...s, out: { ...s.out, type: type as any, duration } } : s)) }; selectCut(f, scene.id); }); };
  return <><Title>Transition</Title>
    <section><div className="cuts" role="radiogroup" aria-label="Transition" onPointerLeave={() => set({ trial: null })}>{[...TRANSITIONS].sort((a, b) => +(b.type === "cut") - +(a.type === "cut")).map((t) => <button type="button" role="radio" key={t.type} aria-checked={t.type === scene.out.type} onPointerEnter={() => set({ trial: t.type === scene.out.type ? null : { id: scene.id, type: t.type } })} onClick={() => choose(t.type, t.duration)}>{CUT_ICON[t.type]}{t.name}</button>)}</div></section>
    {scene.out.type !== "cut" && <section><Row label="Length"><Num label="Transition length" min={0.2} max={Math.max(0.3, +max.toFixed(1))} step={0.05} value={Math.min(scene.out.duration, max)} onChange={(d) => patchScene(scene.id, { out: { ...scene.out, duration: d } }, "cut" + scene.id)} /></Row>
      {tr.dir && <Row label="Direction"><Tabs label="Direction" value={scene.out.dir ?? "left"} options={(tr.type === "slats" ? ["left", "right"] : ["left", "right", "up", "down"]).map((d) => [d as any, { left: <ArrowLeft size={14} />, right: <ArrowRight size={14} />, up: <ArrowUp size={14} />, down: <ArrowDown size={14} /> }[d as "left"], d[0].toUpperCase() + d.slice(1)])} onChange={(dir) => patchScene(scene.id, { out: { ...scene.out, dir } })} /></Row>}</section>}</>;
}
const COLORS = ["#3457f0", "#0a7d5a", "#e5542f", "#8b3dff", "#111114"];
const SHAPES: [Format, number, number][] = [["16:9", 36, 20], ["1:1", 26, 26], ["4:5", 24, 30], ["9:16", 18, 32]];
/** What belongs to the film and not to a scene: its shape and its look. */
function Settings({ film }: { film: Film }) {
  const th = (p: Partial<Film["theme"]>, key = "") => edit((f) => ({ ...f, theme: { ...f.theme, ...p } }), key), [W, H] = SIZES[film.format], colors = COLORS.includes(film.theme.accent.toLowerCase()) ? COLORS : [film.theme.accent, ...COLORS.slice(0, 4)];
  return <><Title acts={<Button icon={<X size={16} />} aria-label="Close film settings" onClick={() => set({ settings: false })} />}>Film settings</Title>
    <section><div className="shapes" role="radiogroup" aria-label="Shape">{SHAPES.map(([x, w, h]) => <button type="button" role="radio" key={x} aria-checked={film.format === x} onClick={() => edit((f) => ({ ...f, format: x }))}><i style={{ width: w, height: h }} />{x}</button>)}</div><Row label="Size"><span className="size">{W} × {H}</span></Row></section>
    <MusicModelPicker film={film} />
    <section><Row label="Color"><div className="swatches" role="radiogroup" aria-label="Color">{colors.map((c) => <button type="button" role="radio" key={c} aria-label={c} aria-checked={c.toLowerCase() === film.theme.accent.toLowerCase()} style={{ background: c }} onClick={() => th({ accent: c })} />)}<label data-tip="Any color"><Plus size={14} /><input type="color" aria-label="Any color" value={film.theme.accent} onChange={(e) => th({ accent: e.target.value }, "accent")} /></label></div></Row>
      <Row label="Type"><Select label="Type" value={film.theme.font} options={Object.entries(FONTS).map(([k, f]) => [k as FontId, f.name])} render={(k, n) => <span style={{ fontFamily: FONTS[k].css }}>{n}</span>} onChange={(font) => th({ font })} /></Row>
      <Row label="Backdrop"><Select label="Backdrop" value={film.theme.backdrop} options={[["studio", "Studio"], ["plain", "Plain"], ["dots", "Dots"], ["grid", "Grid"], ["aura", "Aura"]] as [Backdrop, string][]} onChange={(backdrop) => th({ backdrop })} /></Row>
      <Row label="Grain"><Switch label="Film grain" on={film.theme.grain} onChange={(grain) => th({ grain })} /></Row></section></>;
}
function FilmPanel({ film }: { film: Film }) {
  return <><Title>The whole film</Title>
    <section><Message /></section>
    <MusicPanel film={film} />
    <section><h3>Pictures<Button icon={<Plus size={16} />} aria-label="Add pictures" data-tip="Add pictures" onClick={() => set({ sheet: { kind: "media" } })} /></h3>{film.assets.length ? <button type="button" className="pick" onClick={() => set({ sheet: { kind: "media" } })}><Thumb a={film.assets.find((a) => !a.icon) ?? film.assets[0]} film={film} /><span>{film.assets.length} in this film</span></button>  : null}{!film.assets.some((a) => !a.icon) && <><p className="hint">This film has no screens of your app yet. Add some, then ask Claude to work them in.</p><Button kind="line" onClick={() => set({ sheet: { kind: "media" } })}>Add screens</Button></>}</section></>;
}
export function Inspector() {
  const film = use((s) => s.film)!, sel = use((s) => s.sel), settings = use((s) => s.settings), scene = sel && (sel.kind === "scene" || sel.kind === "cut") && film.scenes.find((s) => s.id === sel.id), box = useRef<HTMLElement>(null);
  useEffect(() => { box.current?.scrollTo(0, 0); }, [sel?.id, sel?.kind, settings]);
  return <aside className="side" ref={box} aria-label="Details">{settings ? <Settings film={film} /> : sel?.kind === "part" ? <PartPanel key={sel.id} film={film} id={sel.id} /> : sel?.kind === "moment" ? <MomentPanel film={film} id={sel.id} /> : !scene ? <FilmPanel film={film} /> : sel!.kind === "cut" ? <CutPanel key={scene.id} film={film} scene={scene} /> : <ScenePanel film={film} scene={scene} />}</aside>;
}
