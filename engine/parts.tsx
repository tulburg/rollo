import { createContext, useContext } from "react";
import type { Asset, Kit, Theme } from "../shared/types.ts";
import { wave } from "./motion.ts";
import { alpha, type Palette } from "./theme.ts";

/** Everything a scene may depend on. No clocks, no randomness: same input, same picture. */
export type Ctx = {
  t: number; d: number; W: number; H: number; pal: Palette; theme: Theme;
  asset: (id?: string) => Asset | undefined; url: (a: Asset) => string;
  /** Playing in real time (videos run) or stepping frame by frame (videos are seeked). */
  live?: boolean; still?: boolean;
  /** The whole length of the scene, and the parts its film shares. */
  dur?: number; kit?: Kit;
};
export const FilmCtx = createContext<Ctx>(null as any);
export const useCtx = () => useContext(FilmCtx);

export function Backdrop({ c, k = 1 }: { c: Pick<Ctx, "t" | "W" | "H" | "pal" | "theme"> & { time: number }; k?: number }) {
  const { pal, theme, W, H, time } = c, kind = theme.backdrop;
  const line = pal.tone === "light" ? "rgba(17,20,50,.10)" : "rgba(255,255,255,.10)";
  const base = kind === "plain" ? pal.bg : `radial-gradient(${W * 0.62}px ${H * 0.72}px at 50% 46%, ${pal.bg} 0%, ${pal.bg} 32%, ${pal.bg2} 128%)`;
  const mask = "radial-gradient(75% 75% at 50% 50%, transparent 38%, #000 100%)";
  return (
    <div style={{ position: "absolute", inset: 0, background: base, opacity: k, overflow: "hidden" }}>
      {kind === "aura" && [0, 1, 2].map((i) => {
        const x = 50 + wave(time, 17 + i * 5, i * 0.33) * 36, y = 58 + wave(time, 21 + i * 4, i * 0.41 + 0.2) * 42;
        const col = pal.tone === "accent" ? pal.ink : theme.accent;
        return <div key={i} style={{ position: "absolute", inset: 0, background: `radial-gradient(${W * 0.36}px ${H * 0.5}px at ${x}% ${y}%, ${alpha(col, pal.tone === "dark" ? 0.3 - i * 0.05 : 0.17 - i * 0.03)}, ${alpha(col, 0)})` }} />;
      })}
      {(kind === "dots" || kind === "studio") && <div style={{ position: "absolute", inset: -60, opacity: kind === "dots" ? 1 : 0.55, backgroundImage: `radial-gradient(${line} 2.2px, transparent 2.8px)`, backgroundSize: "44px 44px", transform: `translate(${wave(time, 24) * 16}px,${wave(time, 31, 0.2) * 16}px)`, maskImage: mask, WebkitMaskImage: mask }} />}
      {kind === "grid" && <div style={{ position: "absolute", inset: 0, opacity: 0.7, backgroundImage: `linear-gradient(${line} 1.5px, transparent 1.5px),linear-gradient(90deg, ${line} 1.5px, transparent 1.5px)`, backgroundSize: "90px 90px", backgroundPosition: "center", maskImage: mask, WebkitMaskImage: mask }} />}
    </div>
  );
}
