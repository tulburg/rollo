import { memo, type CSSProperties, type ReactNode } from "react";
import { SIZES, type Asset, type Film, type Scene } from "../shared/types.ts";
import { clamp, glide, inOut, inn, mix, out, seg } from "./motion.ts";
import { Backdrop, FilmCtx, type Ctx } from "./parts.tsx";
import { defOf } from "./registry.ts";
import { palette } from "./theme.ts";
import { active, layout } from "./timeline.ts";

export type FilmProps = { film: Film; t: number; url: (a: Asset) => string; live?: boolean; still?: boolean; /** Scenes to keep built out of sight, so none has to be built at the moment it is needed. */ keep?: ReadonlySet<string> };

export function ctxFor(film: Film, scene: Scene, t: number, url: (a: Asset) => string, extra: Partial<Ctx> = {}, tail = 0): Ctx {
  const [W, H] = SIZES[film.format];
  // Scenes time their own ending to land before the next one takes over.
  return { t, dur: scene.duration, kit: film.kit, d: scene.duration - tail * 0.72, W, H, pal: palette(film.theme, scene.tone), theme: film.theme, asset: (id) => (id ? film.assets.find((a) => a.id === id) : undefined), url, ...extra };
}
const fill: CSSProperties = { position: "absolute", inset: 0 }, away: CSSProperties = { visibility: "hidden", transform: "translateX(-20000px)", pointerEvents: "none" };
type LayerProps = { c: Ctx; scene: Scene; style?: CSSProperties; back?: ReactNode; off?: boolean };
/** One scene. It always has the same shape, so it lives on when a transition begins or ends around it. */
const Layer = memo(function Layer({ c, scene, style, back, off }: LayerProps) {
  const C = defOf(scene).C;
  return <FilmCtx.Provider value={c}><div data-scene={scene.id} style={{ ...fill, overflow: "hidden", ...(off ? away : style) }}>{back ?? null}<C p={scene.props} /></div></FilmCtx.Provider>;
}, (a, b) => !!a.off && !!b.off && a.scene === b.scene && a.c.theme === b.c.theme && a.c.kit === b.c.kit && a.c.W === b.c.W && a.c.H === b.c.H);

type Look = { a?: CSSProperties; b?: CSSProperties; /** Both scenes carry their own backdrop. */ own?: boolean; under?: ReactNode; over?: ReactNode };
export function FilmFrame({ film, t, url, live, still, keep }: FilmProps) {
  const [W, H] = SIZES[film.format], { slots } = layout(film), { a, b, k } = active(slots, t);
  if (!a) return null;
  const base = { live, still }, cA = ctxFor(film, a.scene, t - a.start, url, base, a.overlap), cB = b && ctxFor(film, b.scene, t - b.start, url, base, b.overlap);
  const bg = (c: Ctx, o = 1) => <Backdrop c={{ ...c, time: t }} k={o} />;
  const look: Look = b && cB ? joint(a.scene, b.scene, k, W, H, (o) => bg(cB, o)) : {};
  return <>
    {look.own ? null : <>{bg(cA)}{look.under}</>}
    {slots.filter((s) => s === a || s === b || keep?.has(s.scene.id)).map((s) => { const c = s === a ? cA : s === b ? cB! : null; return <Layer key={s.scene.id} scene={s.scene} c={c ?? ctxFor(film, s.scene, 0, url)} off={!c} style={s === a ? look.a : look.b} back={c && look.own ? bg(c) : undefined} />; })}
    {look.over}
    {film.theme.grain && <div style={{ ...fill, zIndex: 60, backgroundImage: GRAIN, opacity: 0.05, mixBlendMode: "overlay", pointerEvents: "none" }} />}
  </>;
}
/** How two scenes share the frame, k of the way from one to the other. */
function joint(from: Scene, to: Scene, k: number, W: number, H: number, next: (o: number) => ReactNode): Look {
  const tr = from.out, dir = tr.dir ?? "left", same = from.tone === to.tone, sx = dir === "left" ? 1 : dir === "right" ? -1 : 0, sy = dir === "up" ? 1 : dir === "down" ? -1 : 0;
  // Early films could carry a picture from one ready-made scene to the next. That joint is a flow now.
  const type = (tr.type as string) === "morph" ? "flow" : tr.type, blend = same ? null : next(inOut(clamp((k - 0.1) / 0.75)));
  if (type === "flow") { const x = clamp(k / 0.48), kx = x * x * 0.4 + x * 0.6; return { under: blend, a: { opacity: 1 - kx, transform: `translateY(${-kx * 54}px)`, filter: kx > 0.01 ? `blur(${kx * 14}px)` : undefined }, b: { opacity: seg(k, 0.22, 0.5) } }; }
  if (type === "zoom") { const z = inOut(k); return { under: blend, a: { transform: `scale(${mix(1, 2.3, z)})`, opacity: 1 - seg(k, 0.25, 0.4), filter: `blur(${z * 18}px)` }, b: { transform: `scale(${mix(0.62, 1, out(clamp((k - 0.2) / 0.8)))})`, opacity: seg(k, 0.28, 0.4), filter: k < 0.95 ? `blur(${(1 - out(k)) * 14}px)` : undefined } }; }
  if (type === "push") { const e = glide(k), v = Math.sin(clamp(k * 1.15) * Math.PI) * 16, f = v > 0.4 ? `blur(${v}px)` : undefined; return { own: true, a: { transform: `translate(${-e * W * sx}px,${-e * H * sy}px)`, filter: f }, b: { transform: `translate(${(1 - e) * W * sx}px,${(1 - e) * H * sy}px)`, filter: f } }; }
  if (type === "slats") {
    const n = W > H ? 16 : 10, stops: string[] = [], shine: ReactNode[] = [], w = W / n;
    for (let i = 0; i < n; i++) {
      const j = dir === "right" ? n - 1 - i : i, q = seg(k, (j / n) * 0.55, 0.45, inOut), x0 = (i / n) * 100, x1 = ((i + 1) / n) * 100, m = mix(x0, x1, q);
      stops.push(q >= 1 ? `#000 ${x0}%, #000 ${x1}%` : q <= 0 ? `transparent ${x0}%, transparent ${x1}%` : `#000 ${x0}%, #000 ${Math.max(x0, m - 0.6)}%, transparent ${m}%, transparent ${x1}%`);
      if (q > 0 && q < 1) { const s = Math.sin(q * Math.PI); shine.push(<i key={i} style={{ position: "absolute", top: 0, bottom: 0, left: i * w, width: w, background: `linear-gradient(90deg, rgba(255,255,255,${0.05 * s}), rgba(255,255,255,${0.34 * s}) ${q * 100}%, rgba(0,0,0,${0.22 * s}) ${q * 100 + 1}%, rgba(0,0,0,0))` }} />); }
    }
    const mask = `linear-gradient(90deg, ${stops.join(",")})`; return { own: true, a: { transform: `translateX(${-inOut(k) * 70}px)` }, b: { maskImage: mask, WebkitMaskImage: mask }, over: shine };
  }
  if (type === "mosaic") {
    const cols = Math.round(W / 96), rows = Math.round(H / 96), cw = W / cols, ch = H / rows, R = Math.hypot(W, H) / 2, e = inOut(k) * 1.25; let path = "";
    for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) { const px = (x + 0.5) * cw, py = (y + 0.5) * ch, q = clamp((e - Math.hypot(px - W / 2, py - H / 2) / R) / 0.22); if (q <= 0) continue; const hw = (cw * q) / 2 + 0.6, hh = (ch * q) / 2 + 0.6; path += `M${(px - hw).toFixed(1)} ${(py - hh).toFixed(1)}h${(hw * 2).toFixed(1)}v${(hh * 2).toFixed(1)}h${(-hw * 2).toFixed(1)}z`; }
    return { own: true, b: { clipPath: `path("${path || "M0 0"}")` } };
  }
  if (type === "iris") { const e = inOut(k); return { own: true, a: { transform: `scale(${1 + e * 0.06})` }, b: { clipPath: `circle(${e * Math.hypot(W, H) * 0.52}px at 50% 50%)`, transform: `scale(${mix(1.12, 1, out(k))})` } }; }
  if (type === "drop") { const e = out(clamp(k / 0.45)), f = inn(clamp((k - 0.28) / 0.72)); return { own: true, b: { transform: `scale(${mix(1.08, 1, out(k))})` }, a: { zIndex: 30, borderRadius: 40 * e, boxShadow: "0 60px 140px rgba(10,14,40,.4)", transform: `translate(${-f * W * 0.12}px,${f * H * 1.25}px) rotate(${-e * 5 - f * 9}deg) scale(${mix(1, 0.72, e)})` } }; }
  if (type === "sweep") { const e = inOut(k), ang = sx ? (sx > 0 ? 270 : 90) : sy > 0 ? 0 : 180, p = e * 130 - 15, mask = `linear-gradient(${ang}deg, #000 ${p - 15}%, transparent ${p + 15}%)`; return { own: true, a: { transform: `translate(${-e * 60 * sx}px,${-e * 60 * sy}px)` }, b: { maskImage: mask, WebkitMaskImage: mask, transform: `translate(${(1 - e) * 60 * sx}px,${(1 - e) * 60 * sy}px)` } }; }
  return same ? { a: { opacity: 1 - seg(k, 0, 0.5, inOut) }, b: { opacity: seg(k, 0.45, 0.55, inOut) } } : { own: true, b: { opacity: inOut(k) } };
}
const GRAIN = `url("data:image/svg+xml,${encodeURIComponent("<svg xmlns='http://www.w3.org/2000/svg' width='256' height='256'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='.8' numOctaves='2' stitchTiles='stitch'/><feColorMatrix type='saturate' values='0'/></filter><rect width='256' height='256' filter='url(#n)'/></svg>")}")`;

/** The film at one moment, scaled to fit a width. */
export const FilmView = memo(function FilmView({ width, ...p }: FilmProps & { width: number }) {
  const [W, H] = SIZES[p.film.format], s = width / W;
  return <div style={{ position: "relative", width, height: H * s, overflow: "hidden", contain: "strict" }}><div style={{ position: "absolute", left: 0, top: 0, width: W, height: H, transform: `scale(${s})`, transformOrigin: "0 0", overflow: "hidden" }}><FilmFrame {...p} /></div></div>;
});
