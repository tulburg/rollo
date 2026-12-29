import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Copy, ImagePlus, Music, Plus, Trash2 } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { FilmView } from "../engine/Film.tsx";
import { defOf, fieldsOf, isOwn, nameOf, TRANSITIONS, type Field } from "../engine/registry.ts";
import { bpmOf, dropScene, MUSIC } from "../engine/songs.ts";
import { FONTS } from "../engine/theme.ts";
import { layout } from "../engine/timeline.ts";
import type { Asset, Backdrop, Film, FontId, Format, MusicId, Scene, Tone } from "../shared/types.ts";
import { urlOf } from "./Home.tsx";
import * as P from "./player.ts";
import { askClaude, copyScene, NEW_IDEA, edit, fail, patchProps, patchScene, removeScene, set, setCut, upload, use } from "./store.ts";
import { selectCut } from "./Timeline.tsx";
import { Button, Num, Row, Select, Switch, Tabs } from "./ui.tsx";

const pickAsset = (done: (a: Asset) => void, icon = false) => set({ sheet: { kind: "media", pick: done, icon } });
export function Thumb({ a, film }: { a?: Asset; film: Film }) { if (!a) return <span className="thumb" />; const u = urlOf(film)(a); return a.kind === "video" ? <video className="thumb" src={u} muted preload="metadata" /> : <img className={`thumb ${a.icon ? "icon" : ""}`} src={u} alt="" />; }

function FieldRow({ film, scene, f }: { film: Film; scene: Scene; f: Field }) {
  const v = scene.props[f.k], put = (x: any, key = f.k) => patchProps(scene.id, { [f.k]: x }, key && scene.id + key);
  if (f.type === "area") return <Row label={f.label} top><textarea className="input" data-field={f.k} aria-label={f.label} value={v ?? ""} rows={Math.min(6, Math.max(1, Math.ceil(String(v ?? "").length / 26)))} spellCheck onChange={(e) => put(e.target.value)} /></Row>;
  const a = film.assets.find((x) => x.id === v);
  return <Row label={f.label} top><button type="button" className="pick" onClick={() => pickAsset((x) => put(x.id, ""))}>{a ? <Thumb a={a} film={film} /> : <span className="thumb" style={{ display: "grid", placeItems: "center" }}><ImagePlus size={16} /></span>}<span className={a ? "" : "none"}>{a ? a.name : "Choose a picture"}</span></button></Row>;
}
/** A scene is changed by saying what should be different. */
function Remake({ scene, busy }: { scene: Scene; busy: boolean }) {
  const [text, setText] = useState(""), go = (ask: string) => void askClaude(ask, scene.id).then((ok) => ok && setText(""));
  return <section><form className="remake" onSubmit={(e) => { e.preventDefault(); if (text.trim()) go(text.trim()); }}><textarea className="input" rows={2} disabled={busy} aria-label="What should change in this scene" placeholder="What should change in this scene?" value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); e.currentTarget.form!.requestSubmit(); } }} /><div><Button kind="line" type="submit" disabled={busy || !text.trim()}>Change it</Button><Button kind="line" disabled={busy} onClick={() => go(NEW_IDEA)}>Try another idea</Button></div></form></section>;
}
const TONES: [Tone, string][] = [["light", "Light"], ["dark", "Dark"], ["accent", "Color"]];
function ScenePanel({ film, scene }: { film: Film; scene: Scene }) {
  const def = defOf(scene), fields = fieldsOf(scene), asking = !!use((s) => s.asking);
  return <><header><div><h2>{nameOf(scene)}</h2><p>{(isOwn(scene) && scene.props.idea) || def.about}</p></div><div style={{ display: "flex" }}><Button icon={<Copy size={16} />} aria-label="Duplicate scene" data-tip="Duplicate" data-key="⌘D" onClick={() => copyScene(scene.id)} /><Button className="bad" icon={<Trash2 size={16} />} aria-label="Delete scene" data-tip="Delete" data-key="⌫" onClick={() => removeScene(scene.id)} /></div></header>
    <Remake scene={scene} busy={asking} />
    {fields.length > 0 && <section>{fields.map((f) => <FieldRow key={scene.id + f.k} film={film} scene={scene} f={f} />)}</section>}
    <section><Row label="Length"><Num label="Length" min={def.min} max={def.max} value={scene.duration} onChange={(d) => patchScene(scene.id, { duration: d }, "len" + scene.id)} /></Row><Row label="Background"><Tabs label="Background" value={scene.tone} options={TONES} onChange={(tone) => patchScene(scene.id, { tone })} /></Row>{bpmOf(film.sound.music) > 0 && film.scenes[0]?.id !== scene.id && <Row label="Music drop"><Switch label="The music drops on this scene" on={dropScene(film) === scene.id} onChange={(on) => edit((f) => ({ ...f, sound: { ...f.sound, drop: on ? scene.id : "none" } }))} /></Row>}</section></>;
}
/** The cut itself, drawn with the two real scenes. Pointing at it plays it. */
function CutPic({ film, i, type }: { film: Film; i: number; type: string }) {
  const [on, set] = useState(false), [k, setK] = useState(0.5), tr = TRANSITIONS.find((x) => x.type === type)!, dir = film.scenes[i].out.dir;
  const mini = useMemo(() => ({ ...film, scenes: [{ ...film.scenes[i], out: { type: tr.type, duration: tr.duration || 0, dir } }, film.scenes[i + 1]] }), [film.scenes[i], film.scenes[i + 1], film.theme, type]), { slots } = layout(mini), s = slots[0], url = useMemo(() => urlOf(film), [film.id]);
  useEffect(() => { if (!on) return setK(0.5); let r = 0; const t0 = performance.now(), f = () => { setK((((performance.now() - t0) / 1000) % 1.5) / 1.5); r = requestAnimationFrame(f); }; r = requestAnimationFrame(f); return () => cancelAnimationFrame(r); }, [on]);
  const span = Math.max(s.overlap, 0.3), t = on ? s.end - s.overlap + span * (k * 1.7 - 0.35) : s.end - s.overlap * 0.5 - (tr.type === "cut" ? 0.1 : 0);
  return <div className="pic" onPointerEnter={() => set(true)} onPointerLeave={() => set(false)}><FilmView film={mini} t={Math.max(0, t)} url={url} width={88} still /></div>;
}
function CutPanel({ film, scene }: { film: Film; scene: Scene }) {
  const i = film.scenes.findIndex((s) => s.id === scene.id), next = film.scenes[i + 1], tr = TRANSITIONS.find((x) => x.type === scene.out.type)!;
  if (!next) return null; const max = Math.min(2, scene.duration * 0.45, next.duration * 0.45);
  return <><header><div><h2>{nameOf(scene)} to {nameOf(next)}</h2><p>{tr.about}</p></div></header>
    <section><Button kind="line" icon={<Plus size={16} />} onClick={() => set({ sheet: { kind: "scene", at: i + 1 } })}>Add a scene between them</Button></section>
    <section><div className="cuts" role="radiogroup" aria-label="Transition">{TRANSITIONS.map((t) => <button type="button" role="radio" key={t.type} aria-checked={t.type === scene.out.type} data-tip={t.about} onClick={() => { setCut(scene.id, t.type); requestAnimationFrame(() => { const f = { ...film, scenes: film.scenes.map((s) => (s.id === scene.id ? { ...s, out: { ...s.out, type: t.type, duration: t.duration } } : s)) }; selectCut(f, scene.id); }); }}><CutPic film={film} i={i} type={t.type} />{t.name}</button>)}</div></section>
    {scene.out.type !== "cut" && <section><Row label="Length"><Num label="Transition length" min={0.2} max={Math.max(0.3, +max.toFixed(1))} step={0.05} value={Math.min(scene.out.duration, max)} onChange={(d) => patchScene(scene.id, { out: { ...scene.out, duration: d } }, "cut" + scene.id)} /></Row>
      {tr.dir && <Row label="Direction"><Tabs label="Direction" value={scene.out.dir ?? "left"} options={(tr.type === "slats" ? ["left", "right"] : ["left", "right", "up", "down"]).map((d) => [d as any, { left: <ArrowLeft size={14} />, right: <ArrowRight size={14} />, up: <ArrowUp size={14} />, down: <ArrowDown size={14} /> }[d as "left"], d[0].toUpperCase() + d.slice(1)])} onChange={(dir) => patchScene(scene.id, { out: { ...scene.out, dir } })} /></Row>}</section>}</>;
}
const COLORS = ["#3457f0", "#0a7d5a", "#e5542f", "#8b3dff", "#111114"];
function FilmPanel({ film }: { film: Film }) {
  const file = useRef<HTMLInputElement>(null), th = (p: Partial<Film["theme"]>, key = "") => edit((f) => ({ ...f, theme: { ...f.theme, ...p } }), key), so = (p: Partial<Film["sound"]>, key = "") => edit((f) => ({ ...f, sound: { ...f.sound, ...p } }), key), own = film.sound.music === "file";
  const colors = COLORS.includes(film.theme.accent.toLowerCase()) ? COLORS : [film.theme.accent, ...COLORS.slice(0, 4)];
  return <><header><div><h2>The whole film</h2><p>Select a scene or a cut to change just that</p></div></header>
    <section><Row label="Shape"><Tabs label="Shape" value={film.format} options={(["16:9", "1:1", "4:5", "9:16"] as Format[]).map((x) => [x, x])} onChange={(format) => edit((f) => ({ ...f, format }))} /></Row>
      <Row label="Color"><div className="swatches" role="radiogroup" aria-label="Color">{colors.map((c) => <button type="button" role="radio" key={c} aria-label={c} aria-checked={c.toLowerCase() === film.theme.accent.toLowerCase()} style={{ background: c }} onClick={() => th({ accent: c })} />)}<label data-tip="Any color"><Plus size={14} /><input type="color" aria-label="Any color" value={film.theme.accent} onChange={(e) => th({ accent: e.target.value }, "accent")} /></label></div></Row>
      <Row label="Type"><Select label="Type" value={film.theme.font} options={Object.entries(FONTS).map(([k, f]) => [k as FontId, f.name])} render={(k, n) => <span style={{ fontFamily: FONTS[k].css }}>{n}</span>} onChange={(font) => th({ font })} /></Row>
      <Row label="Backdrop"><Select label="Backdrop" value={film.theme.backdrop} options={[["studio", "Studio"], ["plain", "Plain"], ["dots", "Dots"], ["grid", "Grid"], ["aura", "Aura"]] as [Backdrop, string][]} onChange={(backdrop) => th({ backdrop })} /></Row>
      <Row label="Grain"><Switch label="Film grain" on={film.theme.grain} onChange={(grain) => th({ grain })} /></Row></section>
    <section><h3>Sound</h3><Row label="Music"><Select label="Music" value={film.sound.music} options={[...MUSIC.map((m) => [m.id, m.name] as [MusicId, string]), ["file", own ? "Your track" : "Your own track..."]]} onChange={(m) => (m === "file" && !film.sound.file ? file.current?.click() : so({ music: m }))} /></Row>
      {film.sound.music !== "none" && <Row label="Volume"><Num label="Music volume" min={0} max={100} step={1} unit="%" value={film.sound.musicVolume * 100} onChange={(v) => so({ musicVolume: v / 100 }, "mv")} /></Row>}
      {own && <Button kind="line" icon={<Music size={16} />} onClick={() => file.current?.click()}>Change track</Button>}
      <Row label="Effects"><Switch label="Sound effects" on={film.sound.effects} onChange={(effects) => so({ effects })} /></Row>
      {film.sound.effects && <Row label="Volume"><Num label="Effects volume" min={0} max={100} step={1} unit="%" value={film.sound.effectsVolume * 100} onChange={(v) => so({ effectsVolume: v / 100 }, "ev")} /></Row>}
      <input ref={file} type="file" hidden accept="audio/*" onChange={(e) => { if (e.target.files?.length) upload(e.target.files).catch(fail); e.target.value = ""; }} /></section>
    <section><h3>Pictures<Button icon={<Plus size={16} />} aria-label="Add pictures" data-tip="Add pictures" onClick={() => set({ sheet: { kind: "media" } })} /></h3>{film.assets.length ? <button type="button" className="pick" onClick={() => set({ sheet: { kind: "media" } })}><Thumb a={film.assets.find((a) => !a.icon) ?? film.assets[0]} film={film} /><span>{film.assets.length} in this film</span></button>  : null}{!film.assets.some((a) => !a.icon) && <><p className="hint">This film has no screens of your app yet. Add some, then press the eye at the top to have Claude work them in.</p><Button kind="line" onClick={() => set({ sheet: { kind: "media" } })}>Add screens</Button></>}</section></>;
}
export function Inspector() {
  const film = use((s) => s.film)!, sel = use((s) => s.sel), scene = sel && film.scenes.find((s) => s.id === sel.id), box = useRef<HTMLElement>(null);
  useEffect(() => { box.current?.scrollTo(0, 0); }, [sel?.id, sel?.kind]);
  return <aside className="side" ref={box} aria-label="Details">{!scene ? <FilmPanel film={film} /> : sel!.kind === "cut" ? <CutPanel film={film} scene={scene} /> : <ScenePanel film={film} scene={scene} />}</aside>;
}
