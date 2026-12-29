/** The page the exporter photographs. It only knows how to be at a time. */
import { createRoot } from "react-dom/client";
import { flushSync } from "react-dom";
import "../engine/fonts.ts";
import { fontsReady } from "../engine/fonts.ts";
import { FilmFrame } from "../engine/Film.tsx";
import { faults, pointer, roots, stillness } from "../engine/own.tsx";
import { SIZES, type Asset, type Film } from "../shared/types.ts";

const id = new URLSearchParams(location.search).get("film")!, film: Film = await (await fetch(`/api/films/${id}`)).json();
const url = (a: Asset) => `/files/${film.id}/${a.file}`, [W, H] = SIZES[film.format], root = createRoot(document.getElementById("root")!);
const keep: HTMLImageElement[] = [];
const settled = (v: HTMLVideoElement) => (v.readyState >= 2 && !v.seeking ? null : new Promise<void>((r) => { const f = () => { if (v.readyState >= 2 && !v.seeking) { r(); v.removeEventListener("seeked", f); v.removeEventListener("loadeddata", f); } }; v.addEventListener("seeked", f); v.addEventListener("loadeddata", f); setTimeout(r, 4000); }));
async function seek(t: number) {
  flushSync(() => root.render(<div style={{ position: "relative", width: W, height: H, overflow: "hidden" }}><FilmFrame film={film} t={t} url={url} /></div>));
  const wait: any[] = [...document.querySelectorAll("video"), ...roots().flatMap((r) => [...r.querySelectorAll("video")])].map(settled); for (const i of [...document.images, ...roots().flatMap((r) => [...r.querySelectorAll("img")])]) if (!i.complete) wait.push(i.decode().catch(() => {}));
  if (wait.some(Boolean)) await Promise.all(wait);
}
async function ready() { await fontsReady(); await Promise.all(film.assets.filter((a) => a.kind === "image").map((a) => { const i = new Image(); i.src = url(a); keep.push(i); return i.decode().catch(() => {}); })); await seek(0); await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))); }
/* The quick way to make video: the film is drawn by the graphics chip into a canvas, the motion blur is mixed there, and the media chip encodes it, so no picture ever leaves them. */
let cv: HTMLCanvasElement | undefined, pen: any;
const paint = (alpha: number) => new Promise<void>((ok, no) => { hideBacks(); const late = setTimeout(() => no(new Error("The page was not drawn")), 3000); cv!.addEventListener("paint", () => { clearTimeout(late); try { pen.globalAlpha = alpha; pen.drawElementImage(document.getElementById("root"), 0, 0, W, H); ok(); } catch (e) { no(e); } }, { once: true }); (cv as any).requestPaint(); });
const setup = (scale: number, fps: number): VideoEncoderConfig => ({ codec: scale === 2 ? "avc1.640034" : "avc1.640033", width: W * scale, height: H * scale, framerate: fps, bitrate: scale === 2 ? 90e6 : 36e6, hardwareAcceleration: "prefer-hardware", latencyMode: "quality", avc: { format: "annexb" } } as VideoEncoderConfig);
/** A canvas also draws the back of things that hide it, such as a card that turns over, so they are hidden here by hand. */
const flat = (e: Element) => { const c = getComputedStyle(e), n = (v: string) => v.split(" "), m = new DOMMatrix(); if (c.rotate !== "none") { const r = n(c.rotate), a = parseFloat(r[r.length - 1]); if (r.length === 1) m.rotateSelf(0, 0, a); else if (r.length === 2) m.rotateAxisAngleSelf(+(r[0] === "x"), +(r[0] === "y"), +(r[0] === "z"), a); else m.rotateAxisAngleSelf(+r[0], +r[1], +r[2], a); } if (c.scale !== "none") { const s = n(c.scale).map(Number); m.scaleSelf(s[0], s[1] ?? s[0], s[2] ?? 1); } if (c.transform !== "none") m.multiplySelf(new DOMMatrix(c.transform)); return m; };
const twoSided = new WeakMap<ShadowRoot, HTMLElement[]>();
function hideBacks() {
  for (const r of roots()) { let l = twoSided.get(r); if (!l) twoSided.set(r, (l = /backface-visibility/.test([...r.querySelectorAll("style")].map((s) => s.textContent).join("")) || r.adoptedStyleSheets.length ? [...r.querySelectorAll<HTMLElement>("*")].filter((e) => e.style !== undefined && getComputedStyle(e).backfaceVisibility === "hidden") : []));
    for (const e of l) { let m = flat(e); for (let p = e.parentElement; p && getComputedStyle(p).transformStyle === "preserve-3d"; p = p.parentElement) m = flat(p).multiply(m); const back = m.m11 * m.m22 - m.m12 * m.m21 < 0; if (back) e.style.setProperty("visibility", "hidden", "important"); else e.style.removeProperty("visibility"); } }
}
/** Moves the film into a canvas. Says no where the browser cannot do it, and the pictures are then taken one by one. */
async function quick(scale: number, fps: number, still = false): Promise<boolean> {
  try {
    if (!("requestPaint" in HTMLCanvasElement.prototype) || !("drawElementImage" in CanvasRenderingContext2D.prototype) || /* Only a video that a scene shows is in the way. */ film.assets.some((a) => a.kind === "video" && JSON.stringify(film.scenes).includes(a.id)) || (!still && !(await VideoEncoder.isConfigSupported(setup(scale, fps))).supported)) return false;
    if (!cv) { const el = document.getElementById("root")!; cv = document.createElement("canvas"); cv.width = Math.round(W * scale); cv.height = Math.round(H * scale); cv.setAttribute("content", "drawable"); cv.setAttribute("layoutsubtree", ""); el.setAttribute("drawable", ""); cv.style.cssText = `position:fixed;left:0;top:0;width:${W}px;height:${H}px;display:block`; el.style.cssText = `width:${W}px;height:${H}px`; pen = cv.getContext("2d", { alpha: false }); pen.scale(scale, scale); document.body.append(cv); cv.append(el); }
    await seek(0); await paint(1); return true;
  } catch { return false; }
}
/** A piece of the film as H.264, beginning with a whole picture so that pieces can be put one after the other. */
async function encode(from: number, frames: number, fps: number, sub: number, scale: number): Promise<string> {
  const out: Uint8Array[] = []; let bad: Error | undefined; const enc = new VideoEncoder({ output: (c) => { const b = new Uint8Array(c.byteLength); c.copyTo(b); out.push(b); }, error: (e) => { bad = e; } }); enc.configure(setup(scale, fps));
  for (let f = 0; f < frames && !bad; f++) {
    for (let k = 0; k < sub; k++) { await seek(from + (f + (k / sub) * 0.55) / fps); await paint(1 / (k + 1)); }
    const v = new VideoFrame(cv!, { timestamp: Math.round((f * 1e6) / fps), duration: Math.round(1e6 / fps) }); enc.encode(v, { keyFrame: f % fps === 0 }); v.close(); while (enc.encodeQueueSize > 4 && !bad) await new Promise((r) => setTimeout(r, 1));
  }
  if (!bad) await enc.flush(); if (bad) throw bad; if (out.length !== frames) throw new Error("A picture was lost"); enc.close();
  const r = new FileReader(); await new Promise((ok) => { r.onload = ok; r.readAsDataURL(new Blob(out as BlobPart[])); }); return String(r.result).split(",")[1];
}
/** The canvas as a picture, to compare it with the page itself. */
async function drawn(t: number) { await seek(t); await paint(1); return cv!.toDataURL("image/png").split(",")[1]; }
/* An animated WebP holds only what changed from one picture to the next, in squares of 16 so that no edge falls inside one. */
const CELL = 16; let shown: ImageData | null = null, sheet: OffscreenCanvas | undefined;
async function change(now: ImageData, quality: number): Promise<{ x: number; y: number; w: number; h: number; data?: string; mask?: string }> {
  const { width: w, height: h } = now, was = shown, cols = Math.ceil(w / CELL), rows = Math.ceil(h / CELL), a = new Uint32Array(now.data.buffer), b = was && new Uint32Array(was.data.buffer), on = new Uint8Array(cols * rows); let x0 = cols, y0 = rows, x1 = -1, y1 = -1;
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) { let hit = !b; for (let j = y * CELL; !hit && j < Math.min(h, (y + 1) * CELL); j++) for (let i = j * w + x * CELL, e = j * w + Math.min(w, (x + 1) * CELL); i < e; i++) { const p = a[i], q = b![i]; if (p !== q && (Math.abs((p & 255) - (q & 255)) > 2 || Math.abs(((p >> 8) & 255) - ((q >> 8) & 255)) > 2 || Math.abs(((p >> 16) & 255) - ((q >> 16) & 255)) > 2)) { hit = true; break; } } if (hit) { on[y * cols + x] = 1; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); } }
  if (x1 < 0) return { x: 0, y: 0, w: 1, h: 1 };
  const px = x0 * CELL, py = y0 * CELL, pw = Math.min(w, (x1 + 1) * CELL) - px, ph = Math.min(h, (y1 + 1) * CELL) - py, cut = new ImageData(pw, ph), c = new Uint32Array(cut.data.buffer), mask = new ImageData(pw, ph), m = new Uint32Array(mask.data.buffer);
  if (!shown) shown = new ImageData(w, h); const s = new Uint32Array(shown.data.buffer), is = (x: number, y: number) => x >= 0 && y >= 0 && x < cols && y < rows && on[y * cols + x]; let holes = false;
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const mine = is(x, y), near = mine || is(x - 1, y) || is(x + 1, y) || is(x, y - 1) || is(x, y + 1) || is(x - 1, y - 1) || is(x + 1, y - 1) || is(x - 1, y + 1) || is(x + 1, y + 1), mid = a[Math.min(h - 1, y * CELL + 8) * w + Math.min(w - 1, x * CELL + 8)]; if (!mine) holes = true;
    // What did not change is see-through. Its colour stays beneath, because the packing lets neighbours run into each other a little.
    for (let j = y * CELL; j < Math.min(h, (y + 1) * CELL); j++) { const from = j * w + x * CELL, l = a.subarray(from, j * w + Math.min(w, (x + 1) * CELL)), to = (j - py) * pw + x * CELL - px; if (mine) { s.set(l, from); m.fill(0xff000000, to, to + l.length); } if (near) c.set(l, to); else c.fill(mid, to, to + l.length); }
  }
  const save = async (d: ImageData) => { sheet ??= new OffscreenCanvas(1, 1); sheet.width = pw; sheet.height = ph; sheet.getContext("2d")!.putImageData(d, 0, 0); const r = new FileReader(), blob = await sheet.convertToBlob({ type: "image/webp", quality }); await new Promise((ok) => { r.onload = ok; r.readAsDataURL(blob); }); return String(r.result).split(",")[1]; };
  return { x: px, y: py, w: pw, h: ph, data: await save(cut), ...(holes ? { mask: await save(mask) } : {}) };
}
/** The film in a canvas, small enough for a page. Says no where the browser cannot draw it that way. */
async function small(scale: number): Promise<boolean> { return quick(scale, 30, true); }
/** A piece of the film as WebP pictures. Unless it begins with a whole one, it goes on from the picture before it. */
async function pack(from: number, frames: number, fps: number, whole: boolean, quality: number) {
  const res = [], see = async (t: number) => { await seek(t); await paint(1); return pen.getImageData(0, 0, cv!.width, cv!.height) as ImageData; }; shown = whole ? null : await see(from - 1 / fps);
  for (let f = 0; f < frames; f++) res.push(await change(await see(from + f / fps), quality)); return res;
}
/** The same from a photograph of the page, for browsers that cannot draw it into a canvas. */
async function packShot(jpeg: string, first: "whole" | "before" | "", quality: number) { const i = await createImageBitmap(await (await fetch("data:image/jpeg;base64," + jpeg)).blob()), c = new OffscreenCanvas(i.width, i.height), x = c.getContext("2d")!; x.drawImage(i, 0, 0); const d = x.getImageData(0, 0, i.width, i.height); if (first === "before") { shown = d; return null; } if (first === "whole") shown = null; return change(d, quality); }
/** One scene by itself, as a part of the way through it, for the timeline's pictures. */
async function lone(id: string, part: number) { const s = film.scenes.find((x) => x.id === id)!; flushSync(() => root.render(<div style={{ position: "relative", width: W, height: H, overflow: "hidden" }}><FilmFrame film={{ ...film, scenes: [s] }} t={s.duration * part} url={url} /></div>)); const wait = [...document.querySelectorAll("video"), ...roots().flatMap((r) => [...r.querySelectorAll("video")])].map(settled); if (wait.some(Boolean)) await Promise.all(wait); await Promise.all([...document.images, ...roots().flatMap((r) => [...r.querySelectorAll("img")])].map((i) => i.complete || i.decode().catch(() => {}))); }
(window as any).rollo = { seek, lone, ready, quick, encode, small, pack, packShot, drawn, film, faults: () => faults(W, H), pointer: () => pointer(W, H), stillness };
