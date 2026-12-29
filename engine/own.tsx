/** Scenes Claude designs from nothing: its own HTML, CSS and keyframes, and never a script. The browser's own animations are
 *  held still and moved to the exact time, so a frame is the same in the preview, on the timeline and in the export. */
import { useLayoutEffect, useRef } from "react";
import type { Kit } from "../shared/types.ts";
import { clamp, out, rnd } from "./motion.ts";
import { useCtx, type Ctx } from "./parts.tsx";
import { FONTS, MONO } from "./theme.ts";

type P = Record<string, any>;
export const KINDS = ["click", "key", "tick", "switch", "snap", "pop", "glass", "chime", "win", "sparkle", "slide", "paper", "zip", "whoosh", "rise", "swell", "thud", "sub", "impact", "shutter"] as const;
export type CueKind = (typeof KINDS)[number];
export type Cue = { t: number; kind: CueKind; gain?: number; pan?: number; /** Seconds, for sounds that travel: whoosh, slide, zip, rise, swell, sub. */ len?: number; /** How far up the scale, for sounds with a pitch. */ step?: number };
export const ownCues = (p: P, d: number, c: Ctx): Cue[] => (Array.isArray(p.cues) ? p.cues : []).filter((q: any) => Number.isFinite(q?.t) && KINDS.includes(q.kind)).map((q: any) => ({ t: (q.t * (c.dur ?? d)) / (p.made || c.dur || d), kind: q.kind, gain: clamp(q.gain ?? 0.7, 0, 1), pan: clamp(q.pan ?? 0, -1, 1), ...(Number.isFinite(q.len) ? { len: clamp(q.len, 0.1, 6) } : {}), ...(Number.isFinite(q.step) ? { step: clamp(q.step, 0, 14) } : {}) })).sort((a: Cue, b: Cue) => a.t - b.t);

const TAGS = new Set("div span p b i em strong small h1 h2 h3 h4 ul ol li button label section article header footer nav main aside figure figcaption table thead tbody tr td th pre code kbd br hr img part svg g path rect circle ellipse line polyline polygon text tspan defs lineargradient radialgradient stop clippath mask pattern filter fegaussianblur feoffset feblend fecolormatrix fecomposite fedropshadow feflood femerge femergenode feturbulence fedisplacementmap use symbol marker textpath foreignobject".split(" "));
/** Colours, sizes and pictures may be written; addresses may not. */
export const cleanCss = (css: string) => css.replace(/\/\*[\s\S]*?\*\//g, "").replace(/@(import|charset|namespace|font-face)[^;{]*(;|\{[^}]*\})/gi, "").replace(/\\(?=[0-9a-f]{0,6}\s?[^0-9a-f\s"'])/gi, (m, i, s) => (/content\s*:\s*["'][^"';]*$/.test(s.slice(Math.max(0, i - 80), i)) ? m : "")).replace(/(url|image-set|image|src)\(\s*(?!["']?(#|data:image\/))[^)]*\)/gi, "none").replace(/\bexpression\(|-moz-binding|behavior\s*:/gi, "");
function clean(root: ParentNode) {
  for (const el of [...root.querySelectorAll("*")]) {
    if (!TAGS.has(el.localName.toLowerCase())) { el.remove(); continue; }
    for (const a of [...el.attributes]) { const n = a.name.toLowerCase(); if (n.startsWith("on") || n === "src" || n === "srcset" || n === "ping" || n === "formaction" || (n.endsWith("href") && !a.value.startsWith("#"))) el.removeAttribute(a.name); else if (n === "style" || /url\(/i.test(a.value)) el.setAttribute(a.name, cleanCss(a.value)); }
  }
}
export const ARROW = `<svg viewBox="0 0 30 30" width="100%" height="100%" style="display:block;overflow:visible"><path d="M4.2 2.6 L26.4 13.1 C27.5 13.6 27.4 15.2 26.2 15.5 L17 18.1 L13.6 27.2 C13.2 28.4 11.5 28.3 11.2 27.1 L2.5 4.3 C2.1 3.2 3.2 2.1 4.2 2.6 Z" fill="var(--cursor,#111114)" stroke="#fff" stroke-width="2" stroke-linejoin="round"/></svg>`;
const BASE = `:host{all:initial;position:absolute;inset:0;overflow:hidden;contain:strict}*,*::before,*::after{box-sizing:border-box;transition:none!important}
.stage,.bleed{position:absolute;font-family:var(--font);color:var(--ink);font-size:32px;line-height:1.2;-webkit-font-smoothing:antialiased;font-feature-settings:"calt" 1}.bleed{inset:0}.stage{left:0;top:0;transform-origin:0 0}
:where(.stage *){-webkit-text-stroke-width:calc(var(--stroke)*1px)}.stage h1,.stage h2,.stage h3,.stage h4,.stage p,.stage ul,.stage ol,.stage figure,.stage pre{margin:0;padding:0}.stage ul,.stage ol{list-style:none}.stage button{font:inherit;color:inherit;background:none;border:0;padding:0;text-align:inherit}.stage pre,.stage code,.stage kbd{font-family:var(--mono)}.stage pre{white-space:pre}
.stage h1,.stage h2{font-weight:var(--weight);letter-spacing:var(--track);line-height:1.08;text-wrap:balance}part{display:block}img{display:block;max-width:none}.hot{color:var(--accent);font-style:normal}.u{display:inline-block;white-space:pre}[data-cursor]{display:block;position:absolute;width:54px;height:54px;filter:drop-shadow(0 5px 7px rgba(10,12,30,.24));pointer-events:none}
[data-split] [data-f]{display:contents}
.caret{display:inline-block;width:.07em;height:1.05em;margin:0 0 0 .04em;vertical-align:-.18em;background:var(--caret,var(--accent));border-radius:1px}`;

let ready = false;
/** Numbers a scene may animate from its own keyframes and then use in calc(). */
function register() { if (ready || typeof CSS === "undefined" || !CSS.registerProperty) return; ready = true; for (const n of ["--k1", "--k2", "--k3", "--k4", "--k5", "--k6", "--stroke"]) try { CSS.registerProperty({ name: n, syntax: "<number>", inherits: true, initialValue: "0" }); } catch {} }

/** An outline that grows or fades is ignored by Safari's engine, which draws the preview, and jumps in Chrome's, which draws the video. As a number it is smooth, and the same, in both. */
export const evenStroke = (css: string) => css.replace(/-webkit-text-stroke(-width)?\s*:\s*(\d*\.?\d+)(?:px)?(?![\w.%])\s*([^;}]*)/g, (_, w, n, rest) => `--stroke:${n}${!w && rest.trim() ? `;-webkit-text-stroke-color:${rest.trim()}` : rest}`);

const SLOT = /\{\{\s*([\w-]+)\s*\}\}/g;
/** Puts a word into place. *Starred* words get the accent, and the element remembers which field it came from. */
function fillText(node: Text, word: (k: string) => string | undefined) {
  const s = node.data; if (!s.includes("{{")) return; const doc = node.ownerDocument, svg = node.parentElement?.namespaceURI?.includes("svg"), el = (cls?: string) => { const e = svg ? doc.createElementNS("http://www.w3.org/2000/svg", "tspan") : doc.createElement("span"); if (cls) e.setAttribute("class", cls); return e; };
  const frag = doc.createDocumentFragment(); let at = 0;
  for (const m of s.matchAll(SLOT)) {
    frag.append(s.slice(at, m.index)); at = m.index! + m[0].length; const v = word(m[1]), box = el(); box.setAttribute("data-f", "w:" + m[1]);
    (v ?? "").split(/(\*[^*]+\*)/).forEach((x) => { if (!x) return; if (/^\*[^*]+\*$/.test(x)) { const h = el("hot"); h.textContent = x.slice(1, -1); box.append(h); } else box.append(x); }); frag.append(box);
  }
  frag.append(s.slice(at)); node.replaceWith(frag);
}
const texts = (root: Node) => { const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT), l: Text[] = []; while (w.nextNode()) l.push(w.currentNode as Text); return l; };
/** Splits an element's text into pieces that can be staggered with var(--i). */
function split(el: Element, by: string): HTMLElement[] {
  const res: HTMLElement[] = []; for (const n of texts(el)) { const f = document.createDocumentFragment(); for (const x of by === "letters" ? [...n.data] : n.data.split(/(\s+)/)) { if (!x) continue; if (/^\s+$/.test(x)) { if (by === "letters" && x !== "\n") { const s = document.createElement("span"); s.className = "u"; s.textContent = x; res.push(s); f.append(s); } else f.append(x); continue; } const s = document.createElement("span"); s.className = "u"; s.textContent = x; res.push(s); f.append(s); } n.replaceWith(f); }
  res.forEach((s, i) => s.style.setProperty("--i", String(i))); (el as HTMLElement).style.setProperty("--n", String(res.length)); return res;
}
const nums = (s: string | null) => (s ?? "").trim().split(/[\s,]+/).map(Number);

export type Live = { anims: Animation[]; every: ((t: number, live?: boolean) => void)[]; root: ShadowRoot; stage: HTMLElement };
/** Builds the scene inside its own shadow root, where its styles cannot reach the app or another scene. */
export function build(root: ShadowRoot, p: P, kit: Kit | undefined, c: Ctx): Live {
  register(); const [w0, h0] = Array.isArray(p.shape) ? p.shape : [1920, 1080], box = document.createElement("template"), every: Live["every"] = [];
  const parse = (h: string) => { const t = document.createElement("template"); t.innerHTML = h; clean(t.content); return t.content; };
  box.content.append(parse(String(p.html ?? "")));
  // Parts of the product, shared by the whole film. A part may hold other parts.
  for (let deep = 0; deep < 4; deep++) { const l = [...box.content.querySelectorAll("part[name]")]; if (!l.length) break; for (const x of l) { const d = document.createElement("div"); for (const a of [...x.attributes]) if (a.name !== "name") d.setAttribute(a.name, a.value); d.dataset.part = x.getAttribute("name")!; const h = kit?.parts?.[d.dataset.part]; if (h) d.append(parse(h)); x.replaceWith(d); } }
  // Several of the same thing, each knowing its place in the row and three numbers of its own that never change.
  for (let guard = 0; guard < 40; guard++) { const x = box.content.querySelector<HTMLElement>("[data-repeat]"); if (!x) break; const n = Math.round(clamp(+x.dataset.repeat! || 1, 1, 160)); x.removeAttribute("data-repeat"); const all = Array.from({ length: n }, (_, i) => { const y = x.cloneNode(true) as HTMLElement; for (const [k, v] of [["--i", i], ["--n", n], ["--r1", rnd(i + 1).toFixed(4)], ["--r2", rnd(i * 3 + 71).toFixed(4)], ["--r3", rnd(i * 7 + 313).toFixed(4)]] as const) y.style.setProperty(k, String(v)); return y; }); x.replaceWith(...all); }
  const word = (k: string) => { const v = p["w:" + k] ?? kit?.words?.[k]; return v === undefined ? undefined : String(v); };
  for (const n of texts(box.content)) fillText(n, word);
  for (const x of box.content.querySelectorAll("*")) for (const a of [...x.attributes]) if (a.value.includes("{{")) x.setAttribute(a.name, a.value.replace(SLOT, (_, k) => word(k) ?? ""));
  for (const x of box.content.querySelectorAll<HTMLElement>("[data-pic]")) { const a = c.asset(p["p:" + x.dataset.pic]) ?? c.asset(kit?.pics?.[x.dataset.pic!]); if (!a) { x.style.visibility = "hidden"; continue; } if (a.kind === "video") { const v = document.createElement("video"); for (const q of [...x.attributes]) v.setAttribute(q.name, q.value); v.muted = true; v.playsInline = true; v.preload = "auto"; v.src = c.url(a); x.replaceWith(v); every.push((t, live) => { const s = a.duration ? t % a.duration : t; /* While playing, the video runs by itself and is only corrected when it drifts. */ if (live) { if (v.paused) v.play().catch(() => {}); if (Math.abs(v.currentTime - s) > 0.25) v.currentTime = s; } else { if (!v.paused) v.pause(); if (Math.abs(v.currentTime - s) > 0.02) v.currentTime = s; } }); } else { const i = x as HTMLImageElement; i.decoding = "sync"; i.draggable = false; i.src = c.url(a); } }
  for (const x of box.content.querySelectorAll("[data-cursor]")) x.innerHTML = ARROW;
  for (const x of box.content.querySelectorAll("[data-split]")) split(x, x.getAttribute("data-split")!);
  // data-type="start seconds": the text types itself, with a caret that waits politely.
  for (const x of box.content.querySelectorAll("[data-type]")) { const [from = 0, len = 1] = nums(x.getAttribute("data-type")), line = document.createElement("span"), l = (line.append(...x.childNodes), x.append(line), split(x, "letters")), caret = document.createElement("span"); caret.className = "caret"; if (x.getAttribute("data-caret") !== "none") line.append(caret); let was = -1; every.push((t) => { const n = Math.round(clamp((t - from) / Math.max(0.05, len)) * l.length); if (n !== was) { for (let i = 0; i < l.length; i++) l[i].style.display = i < n ? "" : "none"; if (n) l[n - 1].after(caret); else line.prepend(caret); if (x.getAttribute("data-caret") === "none") caret.remove(); was = n; } const done = t > from + len; caret.style.opacity = (t < from || done) && (t * 1.6) % 1 > 0.55 ? "0" : done && t > from + len + 1.4 ? "0" : "1"; }); }
  // data-count="from to start seconds [decimals]"
  for (const x of box.content.querySelectorAll("[data-count]")) { const [a = 0, b = 0, from = 0, len = 1, dp = 0] = nums(x.getAttribute("data-count")); every.push((t) => { x.textContent = (a + (b - a) * out(clamp((t - from) / Math.max(0.05, len)))).toLocaleString("en-US", { minimumFractionDigits: dp, maximumFractionDigits: dp }); }); }
  const style = document.createElement("style"); style.textContent = BASE + "\n" + evenStroke(cleanCss((kit?.css ?? "") + "\n" + (p.css ?? "")));
  const stage = document.createElement("div"), bleed = document.createElement("div"); stage.className = "stage"; bleed.className = "bleed"; bleed.append(...box.content.querySelectorAll("[data-bg]")); stage.append(box.content);
  const s = Math.min(c.W / w0, c.H / h0); Object.assign(stage.style, { width: w0 + "px", height: h0 + "px", transform: `translate(${(c.W - w0 * s) / 2}px,${(c.H - h0 * s) / 2}px) scale(${s})`, /* In another shape, what left the frame stays gone. */ overflow: Math.abs(c.W / c.H - w0 / h0) > 0.01 ? "hidden" : "" });
  root.replaceChildren(style, bleed, stage); return { anims: gather(root), every, root, stage };
}
/** What an animation changes. Safari leaves the custom numbers out of its own answer, so they are read from the style sheet. */
function changes(root: ShadowRoot) {
  const own = new Map<string, string[]>(); for (const s of root.querySelectorAll("style")) for (const m of (s.textContent ?? "").matchAll(/@keyframes\s+([\w-]+)\s*\{((?:[^{}]*\{[^{}]*\})*)/g)) own.set(m[1], [...new Set(m[2].match(/--[\w-]+(?=\s*:)/g) ?? [])]);
  return (a: Animation) => [...new Set([...(a.effect as KeyframeEffect).getKeyframes().flatMap((k) => Object.keys(k)).filter((k) => !["offset", "computedOffset", "easing", "composite"].includes(k)), ...(own.get((a as CSSAnimation).animationName) ?? [])])];
}
/** Takes hold of every animation. When one element enters and later leaves with two of them, the leaving one must not reach back and undo the entrance. */
function gather(root: ShadowRoot) {
  const l = root.getAnimations(), of = changes(root), seen = new Map<string, Set<string>>();
  for (const a of l) { a.pause(); const e = a.effect as KeyframeEffect | null; if (!e?.target) continue; let id = (e.target as any).__own as string; if (!id) (e.target as any).__own = id = String(seen.size) + Math.random(); const key = id + (e.pseudoElement ?? ""), was = seen.get(key) ?? new Set<string>(), mine = new Set(of(a)), f = e.getTiming().fill;
    if ([...mine].some((k) => was.has(k)) && (f === "both" || f === "backwards")) e.updateTiming({ fill: f === "both" ? "forwards" : "none" }); mine.forEach((k) => was.add(k)); seen.set(key, was); }
  return l;
}
/** A thumbnail never moves, but a browser keeps a layer of graphics memory ready for each paused animation. Here every animated value becomes a plain style, and the animations go. */
function freeze(l: Live) {
  const names = changes(l.root), set = new Map<Element, Map<string, Map<string, string>>>(), css = (k: string) => (k.startsWith("--") ? k : k === "cssFloat" ? "float" : k === "cssOffset" ? "offset" : k.replace(/[A-Z]/g, (x) => "-" + x.toLowerCase()));
  for (const a of l.anims) { const e = a.effect as KeyframeEffect | null, el = e?.target; if (!e || !el) continue; const of = e.pseudoElement ?? "", parts = set.get(el) ?? new Map<string, Map<string, string>>(), vals = parts.get(of) ?? new Map<string, string>(), now = getComputedStyle(el, of || null); for (const k of names(a)) { const n = css(k); if (!vals.has(n)) vals.set(n, now.getPropertyValue(n)); } parts.set(of, vals); set.set(el, parts); }
  let n = 0, rules = "*,*::before,*::after{animation:none!important;transition:none!important;will-change:auto!important}";
  for (const [el, parts] of set) for (const [of, vals] of parts) { if (of) { const id = el.getAttribute("data-held") ?? String(n++); el.setAttribute("data-held", id); rules += `[data-held="${id}"]${of}{${[...vals].map(([k, v]) => `${k}:${v}!important`).join(";")}}`; } else for (const [k, v] of vals) (el as HTMLElement).style.setProperty(k, v, "important"); }
  const s = document.createElement("style"); s.textContent = rules; l.root.append(s); l.anims = [];
}
export function Own({ p }: { p: P }) {
  const c = useCtx(), host = useRef<HTMLDivElement>(null), live = useRef<Live | null>(null), frozen = useRef(false), font = FONTS[c.theme.font], dur = c.dur ?? c.d, made = p.made || dur, t = clamp(c.t / dur, 0, 1) * made, at = useRef("");
  const pics = Object.keys(p).filter((k) => k.startsWith("p:")).map((k) => c.asset(p[k])?.file).join();
  useLayoutEffect(() => { const h = host.current!, root = h.shadowRoot ?? h.attachShadow({ mode: "open" }); live.current = build(root, p, c.kit, c); frozen.current = false; at.current = ""; }, [p, c.kit, c.W, c.H, pics]);
  // The colours can change while the scene stays: they are only variables.
  useLayoutEffect(() => { let l = live.current; if (!l) return; const key = t.toFixed(5); if (frozen.current) { if (at.current === key && c.still) return; l = live.current = build(l.root, p, c.kit, c); frozen.current = false; at.current = ""; } if (at.current === key && !c.live) { if (l.anims.every((a) => a.playState !== "idle")) return; } at.current = key;
    const s = host.current!.style; s.setProperty("--t", t.toFixed(4)); s.setProperty("--p", (t / made).toFixed(5));
    if (l.anims.some((a) => a.playState === "idle")) l.anims = gather(l.root); for (const f of l.every) f(t, c.live); for (const a of l.anims) a.currentTime = t * 1000; if (c.still) { freeze(l); frozen.current = true; } });
  const v = { "--accent": c.pal.accent, "--on-accent": c.pal.onAccent, "--ink": c.pal.ink, "--sub": c.pal.sub, "--bg": c.pal.bg, "--bg2": c.pal.bg2, "--card": c.pal.card, "--card-ink": c.pal.cardInk, "--card-sub": c.pal.cardSub, "--line": c.pal.line, "--font": font.css, "--mono": MONO, "--weight": font.weight, "--track": font.track + "em", "--d": made } as Record<string, any>;
  return <div data-own="" ref={host} style={{ position: "absolute", inset: 0, ...v }} />;
}
/** The words of a scene from an early film, plainly, so its place in the film can still be read. */
export function Old({ p }: { p: P }) {
  const c = useCtx(), font = FONTS[c.theme.font], text = String([p.headline, p.text, p.line, p.title, p.name, p.value].find((x) => typeof x === "string" && x.trim()) ?? "").replace(/\*/g, "");
  return <div style={{ position: "absolute", inset: 0, display: "grid", placeItems: "center", padding: "0 12%", textAlign: "center", textWrap: "balance", color: c.pal.sub, fontFamily: font.css, fontWeight: font.weight, letterSpacing: `${font.track}em`, fontSize: 84, lineHeight: 1.1 }}>{text}</div>;
}
export const roots = () => [...document.querySelectorAll("[data-own]")].map((x) => x.shadowRoot).filter(Boolean) as ShadowRoot[];

/** What a careful eye would catch in a still: words cut off, words on top of words, words too small to read, an empty frame. */
export function faults(W: number, H: number): string[] {
  const res: string[] = [], list: { s: string; r: DOMRect; el: Element; px: number }[] = [];
  for (const root of roots()) for (const n of texts(root)) {
    const el = n.parentElement, s = n.data.trim(); if (!el || !s || el.closest("style")) continue; let o = 1; for (let x: Element | null = el; x; x = x.parentElement) { const q = getComputedStyle(x); if (q.display === "none" || q.visibility === "hidden") { o = 0; break; } o *= +q.opacity; } if (o < 0.55) continue;
    const g = document.createRange(); g.selectNodeContents(n); const r = g.getBoundingClientRect(); if (r.width < 2 || r.height < 2 || r.right < 0 || r.bottom < 0 || r.left > W || r.top > H) continue;
    let q: Element | null = el, hid = false; while (q && !hid) { const ov = getComputedStyle(q).overflow; if (ov !== "visible") { const b = q.getBoundingClientRect(); if (r.right < b.left + 2 || r.left > b.right - 2 || r.bottom < b.top + 2 || r.top > b.bottom - 2) hid = true; } q = q.parentElement; } if (hid) continue;
    const k = (el as HTMLElement).offsetHeight ? el.getBoundingClientRect().height / (el as HTMLElement).offsetHeight : 1; list.push({ s, r, el, px: parseFloat(getComputedStyle(el).fontSize) * k });
  }
  const label = (s: string) => `"${s.slice(0, 40)}"`, group = (el: Element) => el.closest("[data-f],[data-split],[data-type]") ?? el;
  for (const x of list) if (x.px > 40 && (x.r.left < 24 || x.r.right > W - 24 || x.r.top < 16 || x.r.bottom > H - 16)) res.push(`large text ${label(x.s)} touches or crosses the edge of the frame`);
  for (let i = 0; i < list.length && i < 260; i++) for (let j = i + 1; j < list.length && j < 260; j++) { const a = list[i], b = list[j]; if (group(a.el) === group(b.el) || a.s.includes(b.s) || b.s.includes(a.s) || Math.max(a.px, b.px) < 26) continue; const w = Math.min(a.r.right, b.r.right) - Math.max(a.r.left, b.r.left), h = Math.min(a.r.bottom, b.r.bottom) - Math.max(a.r.top, b.r.top); if (w > 8 && h > 8 && w * h > 0.22 * Math.min(a.r.width * a.r.height, b.r.width * b.r.height)) res.push(`text ${label(a.s)} sits on top of ${label(b.s)}`); }
  if (list.length && Math.max(...list.map((x) => x.px)) < 26) res.push(`nothing here is big enough to read in a video: the largest text is ${Math.max(...list.map((x) => x.px)).toFixed(0)}px`);
  return [...new Set(res)].slice(0, 6);
}

/** Whether the pointer is on something at the moment it presses. */
export function pointer(W: number, H: number): string | null {
  for (const root of roots()) for (const cur of root.querySelectorAll<HTMLElement>("[data-cursor]")) {
    let o = 1; for (let x: Element | null = cur; x; x = x.parentElement) { const q = getComputedStyle(x); if (q.display === "none" || q.visibility === "hidden") { o = 0; break; } o *= +q.opacity; } if (o < 0.4) continue;
    const r = cur.getBoundingClientRect(), x = r.left + 2, y = r.top + 2; if (x < 0 || y < 0 || x > W || y > H) return "the pointer presses outside the frame";
    const on = root.elementsFromPoint(x, y).some((e) => { if (cur.contains(e) || e.closest("[data-bg]") || e.classList.contains("stage") || e.classList.contains("bleed")) return false; const b = e.getBoundingClientRect(); return b.width * b.height < W * H * 0.9 && b.width > 4; });
    if (!on) return `the pointer presses empty space at (${Math.round(x)}, ${Math.round(y)}) of the frame`;
  }
  return null;
}
/** Stretches of a scene in which nothing at all moves, in seconds. */
export function stillness(d: number): [number, number][] {
  const busy: [number, number][] = [];
  for (const root of roots()) { for (const a of root.getAnimations()) { const t = a.effect?.getComputedTiming(); if (!t || t.iterations === Infinity) continue; const from = +(t.delay ?? 0) / 1000; busy.push([from, from + Number(t.activeDuration ?? 0) / 1000]); } for (const x of root.querySelectorAll("[data-type],[data-count]")) { const n = nums(x.getAttribute("data-type") ?? x.getAttribute("data-count")), [from, len] = x.hasAttribute("data-type") ? n : n.slice(2); busy.push([from ?? 0, (from ?? 0) + (len ?? 1)]); } }
  const res: [number, number][] = []; let at = 0; for (const [a, b] of busy.sort((x, y) => x[0] - y[0])) { if (a - at > 1.5) res.push([at, a]); at = Math.max(at, b); } if (d - at > 1.5) res.push([at, d]); return res;
}
