/** Words are changed where they stand: pointing at one marks it, and a click puts the text pointer into it. */
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type RefObject } from "react";
import * as P from "./player.ts";
import { get, patchProps, set, toast } from "./store.ts";

type Box = { x: number; y: number; w: number; h: number };
type Spot = { el: HTMLElement; scene: string; key: string; box: Box };
const roots = (screen: Element) => [...screen.querySelectorAll<HTMLElement>("[data-own]")].filter((h) => h.shadowRoot && h.checkVisibility({ visibilityProperty: true }));
const firstText = (el: Node) => { const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT); while (w.nextNode()) if (w.currentNode.textContent!.trim()) return w.currentNode as Text; return null; };
const rectsOf = (el: Node) => { const r = document.createRange(); r.selectNodeContents(el); return [...r.getClientRects()].filter((q) => q.width > 1 && q.height > 1); };
const around = (l: DOMRect[]): Box => { const x = Math.min(...l.map((r) => r.left)), y = Math.min(...l.map((r) => r.top)); return { x, y, w: Math.max(...l.map((r) => r.right)) - x, h: Math.max(...l.map((r) => r.bottom)) - y }; };
/** Whether this element would hide what is behind it. */
const covers = (el: Element) => { const c = getComputedStyle(el); return /^(img|video|canvas|image)$/i.test(el.tagName) || c.backgroundImage !== "none" || !/^(transparent|rgba\(.*, 0\))$/.test(c.backgroundColor); };
/** The word under the pointer. Decoration lying over a word does not keep it from being edited, but something that hides it does. */
function find(screen: Element, x: number, y: number): Spot | null {
  let best: Spot | null = null;
  for (const host of roots(screen)) { const root = host.shadowRoot!, top = root.elementsFromPoint(x, y).filter((e) => root.contains(e));
    for (const el of root.querySelectorAll<HTMLElement>('[data-f^="w:"]')) { const t = firstText(el)?.parentElement; if (!t?.checkVisibility({ visibilityProperty: true, opacityProperty: true })) continue; const l = rectsOf(el); if (!l.length) continue; const b = around(l); if (x < b.x - 4 || x > b.x + b.w + 4 || y < b.y - 3 || y > b.y + b.h + 3) continue;
      const over = top.findIndex((e) => e === el || e.contains(el) || el.contains(e)); if (top.slice(0, over < 0 ? top.length : over).some(covers)) continue;
      if (!best || b.w * b.h < best.box.w * best.box.h) best = { el, scene: host.closest<HTMLElement>("[data-scene]")!.dataset.scene!, key: el.dataset.f!, box: b }; } }
  return best;
}
type Edit = Spot & { was: string; css: CSSProperties; wide: number | null; line: number };
/** The same letters, at the size they have on screen. */
function open(s: Spot): Edit | null {
  const scene = get().film!.scenes.find((x) => x.id === s.scene), t = firstText(s.el)?.parentElement; if (!scene || !t) return null;
  let host: HTMLElement | null = s.el; while (host && !((host as HTMLElement).offsetWidth > 0 && getComputedStyle(host).display !== "inline")) host = host.parentElement; const k = host ? host.getBoundingClientRect().width / host.offsetWidth : 1, box = host && getComputedStyle(host), c = getComputedStyle(t), first = rectsOf(s.el)[0], size = parseFloat(c.fontSize) * k, line = c.lineHeight === "normal" ? first.height : parseFloat(c.lineHeight) * k, many = s.box.h > Math.max(line, first.height) * 1.5, clear = /^rgba\(.*, 0\)$/.test(c.webkitTextFillColor);
  const own = s.el.closest<HTMLElement>("*")!.getRootNode() as ShadowRoot, shown = (s.el.dataset.f && scene.props[s.key]) ?? get().film!.kit?.words?.[s.key.slice(2)] ?? s.el.textContent ?? "";
  const inner = host && box ? { x: host.getBoundingClientRect().left + parseFloat(box.paddingLeft) * k, w: host.getBoundingClientRect().width - (parseFloat(box.paddingLeft) + parseFloat(box.paddingRight)) * k } : null;
  return { ...s, box: { ...s.box, ...(many && inner ? { x: inner.x, w: inner.w } : {}), y: first.top + first.height / 2 - line / 2 }, was: String(shown), wide: many && inner ? inner.w : null, line,
    css: { fontFamily: c.fontFamily, fontSize: size, fontWeight: c.fontWeight as any, fontStyle: c.fontStyle, fontStretch: c.fontStretch, letterSpacing: c.letterSpacing === "normal" ? undefined : parseFloat(c.letterSpacing) * k, lineHeight: `${line}px`, textTransform: c.textTransform as any, textAlign: c.textAlign as any, color: clear ? getComputedStyle(own.host).getPropertyValue("--accent") : c.webkitTextFillColor, whiteSpace: many ? "pre-wrap" : "pre" } };
}
function Field({ e, screen, done }: { e: Edit; screen: DOMRect; done: () => void }) {
  const [text, setText] = useState(e.was), ref = useRef<HTMLTextAreaElement>(null), over = useRef(false);
  const all = () => [...(e.el.getRootNode() as ShadowRoot).querySelectorAll<HTMLElement>(`[data-f="${CSS.escape(e.key)}"]`)];
  useLayoutEffect(() => { const l = all(), kids = l.flatMap((x) => [x, ...x.querySelectorAll<HTMLElement>("*")]).map((x) => [x, x.style.getPropertyValue("visibility"), x.style.getPropertyPriority("visibility")] as const); for (const [x] of kids) x.style.setProperty("visibility", "hidden", "important"); ref.current!.focus(); ref.current!.select(); return () => { for (const [x, v, p] of kids) x.style.setProperty("visibility", v, p); }; }, []);
  // As wide and as high as its words, growing from the side they are set from.
  useLayoutEffect(() => { const t = ref.current!; t.style.width = "0"; t.style.height = "0"; const w = e.wide ?? t.scrollWidth + 2; t.style.width = `${w}px`; t.style.height = `${Math.max(e.line, t.scrollHeight)}px`; const mid = e.box.x + e.box.w / 2, a = e.css.textAlign; t.style.left = `${(e.wide ? e.box.x : a === "center" ? mid - w / 2 : a === "right" || a === "end" ? e.box.x + e.box.w - w : e.box.x) - screen.left}px`; }, [text]);
  const end = (keep: boolean) => { if (over.current) return; over.current = true; done(); if (keep && text !== e.was) { patchProps(e.scene, { [e.key]: text }); if (!text.trim()) toast("Text removed", { undo: true }); } };
  return <textarea ref={ref} className="words" aria-label="Text on screen" spellCheck={false} rows={1} style={{ ...e.css, top: e.box.y - screen.top }} value={text} onChange={(x) => setText(x.target.value)} onBlur={() => end(true)} onClick={(x) => x.stopPropagation()}
    onKeyDown={(x) => { x.stopPropagation(); if (x.key === "Escape") { x.preventDefault(); end(false); } if (x.key === "Enter" && !x.shiftKey && !x.nativeEvent.isComposing) { x.preventDefault(); end(true); } }} />;
}
/** Lies over the preview. Clicking anything that is not a word selects the scene, as before. */
export function Words({ screen, playing, pick }: { screen: RefObject<HTMLDivElement | null>; playing: boolean; pick: () => void }) {
  const [over, setOver] = useState<Box | null>(null), [edit, setEdit] = useState<Edit | null>(null), raf = useRef(0), rect = () => screen.current!.getBoundingClientRect();
  useEffect(() => { if (playing) setOver(null); }, [playing]); useEffect(() => () => cancelAnimationFrame(raf.current), []);
  const look = (e: React.PointerEvent) => { if (playing || edit) return; const { clientX: x, clientY: y } = e; cancelAnimationFrame(raf.current); raf.current = requestAnimationFrame(() => { if (!screen.current) return; const s = find(screen.current, x, y), b = s?.box ?? null; setOver((o) => (o && b && o.x === b.x && o.y === b.y && o.w === b.w ? o : b)); }); };
  const click = (e: React.MouseEvent) => { const { clientX: x, clientY: y } = e, was = P.isPlaying(); P.pause(); pick(); if (was) return; const s = find(screen.current!, x, y), o = s && open(s); if (!s || !o) return; set({ sel: { kind: "scene", id: s.scene } }); setOver(null); setEdit(o); };
  const r = over && screen.current ? rect() : null;
  return <><div className={`over ${over ? "text" : ""}`} onPointerMove={look} onPointerLeave={() => { cancelAnimationFrame(raf.current); setOver(null); }} onClick={click} />{over && r && <div className="mark" style={{ left: over.x - r.left - 8, top: over.y - r.top - 6, width: over.w + 16, height: over.h + 12 }} />}{edit && screen.current && <Field key={edit.scene + edit.key} e={edit} screen={rect()} done={() => setEdit(null)} />}</>;
}
