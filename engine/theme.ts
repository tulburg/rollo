import type { FontId, Theme, Tone } from "../shared/types.ts";

export const FONTS: Record<FontId, { name: string; css: string; weight: number; track: number; scale: number }> = {
  inter: { name: "Inter Tight", css: "'Inter Tight Variable', sans-serif", weight: 500, track: -0.032, scale: 1 },
  geist: { name: "Geist", css: "'Geist Variable', sans-serif", weight: 500, track: -0.045, scale: 0.97 },
  bricolage: { name: "Bricolage", css: "'Bricolage Grotesque Variable', sans-serif", weight: 600, track: -0.035, scale: 1 },
  space: { name: "Space Grotesk", css: "'Space Grotesk Variable', sans-serif", weight: 500, track: -0.045, scale: 0.95 },
  serif: { name: "Instrument Serif", css: "'Instrument Serif', serif", weight: 400, track: -0.022, scale: 1.18 },
};
export const MONO = "'Geist Mono Variable', ui-monospace, monospace";

export const rgb = (hex: string) => { const n = parseInt(hex.replace("#", "").padEnd(6, "0").slice(0, 6), 16) || 0; return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
export const alpha = (hex: string, a: number) => `rgba(${rgb(hex).join(",")},${a})`;
export const lum = (hex: string) => { const [r, g, b] = rgb(hex).map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
export const blend = (a: string, b: string, k: number) => { const x = rgb(a), y = rgb(b); return "#" + x.map((v, i) => Math.round(v + (y[i] - v) * k).toString(16).padStart(2, "0")).join(""); };

export type Palette = { tone: Tone; bg: string; bg2: string; ink: string; sub: string; card: string; cardInk: string; cardSub: string; line: string; accent: string; onAccent: string; shadow: number };

export function palette(theme: Theme, tone: Tone): Palette {
  const a = theme.accent, onAccent = lum(a) > 0.42 ? "#111114" : "#ffffff";
  if (tone === "dark") {
    // A dark accent would vanish on a dark stage, so it is lifted until it reads.
    let acc = a; for (let i = 0; i < 12 && lum(acc) < 0.2; i++) acc = blend(acc, "#ffffff", 0.12);
    return { tone, bg: "#0a0b0e", bg2: "#15171d", ink: "#f6f6f8", sub: "#9b9ca8", card: "#17181d", cardInk: "#f3f3f6", cardSub: "#8f909c", line: "rgba(255,255,255,.11)", accent: acc, onAccent: lum(acc) > 0.42 ? "#111114" : "#fff", shadow: 0.55 };
  }
  if (tone === "accent") {
    const light = lum(a) > 0.42;
    return { tone, bg: a, bg2: blend(a, light ? "#ffffff" : "#000000", 0.14), ink: onAccent, sub: alpha(onAccent, 0.72), card: "#ffffff", cardInk: "#121215", cardSub: "#73737e", line: alpha(onAccent, 0.2), accent: onAccent, onAccent: a, shadow: 0.3 };
  }
  let acc = a; for (let i = 0; i < 12 && lum(acc) > 0.3; i++) acc = blend(acc, "#000000", 0.1);
  return { tone, bg: "#ffffff", bg2: "#eef0f5", ink: "#111114", sub: "#6d6e79", card: "#ffffff", cardInk: "#121215", cardSub: "#73737e", line: "rgba(17,17,20,.09)", accent: acc, onAccent: lum(acc) > 0.42 ? "#111114" : "#fff", shadow: 0.2 };
}
