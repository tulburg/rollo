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
(window as any).rollo = { seek, ready, film, faults: () => faults(W, H), pointer: () => pointer(W, H), stillness };
