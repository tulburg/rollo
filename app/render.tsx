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
async function quick(scale: number, fps: number): Promise<boolean> {
  try {
    if (!("requestPaint" in HTMLCanvasElement.prototype) || !("drawElementImage" in CanvasRenderingContext2D.prototype) || /* Only a video that a scene shows is in the way. */ film.assets.some((a) => a.kind === "video" && JSON.stringify(film.scenes).includes(a.id)) || !(await VideoEncoder.isConfigSupported(setup(scale, fps))).supported) return false;
    if (!cv) { const el = document.getElementById("root")!; cv = document.createElement("canvas"); cv.width = W * scale; cv.height = H * scale; cv.setAttribute("content", "drawable"); cv.setAttribute("layoutsubtree", ""); el.setAttribute("drawable", ""); cv.style.cssText = `position:fixed;left:0;top:0;width:${W}px;height:${H}px;display:block`; el.style.cssText = `width:${W}px;height:${H}px`; pen = cv.getContext("2d", { alpha: false }); pen.scale(scale, scale); document.body.append(cv); cv.append(el); }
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
(window as any).rollo = { seek, ready, quick, encode, drawn, film, faults: () => faults(W, H), pointer: () => pointer(W, H), stillness };
