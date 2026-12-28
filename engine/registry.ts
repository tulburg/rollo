import type { ComponentType } from "react";
import type { Scene, TransitionType } from "../shared/types.ts";
import type { Ctx } from "./parts.tsx";
import { Old, Own, ownCues, type Cue } from "./own.tsx";

export type Field = { k: string; label: string; type: "area" | "asset" };
/** Every scene is designed for its film. Nothing here is ready-made. */
export type SceneDef = { type: string; name: string; about: string; duration: number; min: number; max: number; C: ComponentType<{ p: Record<string, any> }>; cues: (p: Record<string, any>, d: number, c: Ctx) => Cue[] };
export const OWN: SceneDef = { type: "own", name: "Scene", about: "Designed for this film", duration: 3.6, min: 0.6, max: 12, C: Own, cues: ownCues };
/** Early films had ready-made scenes. Those keep their place and their words until Claude designs them. */
const OLD: SceneDef = { ...OWN, type: "old", name: "Not designed yet", about: "From an early version of Rollo. Say what should happen here, and Claude designs it.", C: Old, cues: () => [] };
export const isOwn = (s: Pick<Scene, "type">) => s.type === "own";
export const defOf = (s: Pick<Scene, "type">) => (isOwn(s) ? OWN : OLD);
export const nameOf = (s: Pick<Scene, "type" | "props">): string => (isOwn(s) && s.props.title) || defOf(s).name;
const spoken = (k: string) => { const s = k.replace(/[-_]+/g, " ").replace(/([a-z])([A-Z0-9])/g, "$1 $2").toLowerCase(); return s.charAt(0).toUpperCase() + s.slice(1); };
/** What can be edited by hand: every word and every picture in the scene. */
export function fieldsOf(s: Pick<Scene, "type" | "props">): Field[] {
  if (!isOwn(s)) return []; const k = Object.keys(s.props);
  return [...k.filter((x) => x.startsWith("w:")).map((x): Field => ({ k: x, label: spoken(x.slice(2)), type: "area" })), ...k.filter((x) => x.startsWith("p:")).map((x): Field => ({ k: x, label: spoken(x.slice(2)), type: "asset" }))];
}

export const TRANSITIONS: { type: TransitionType; name: string; about: string; dir?: boolean; duration: number }[] = [
  { type: "flow", name: "Flow", about: "One lifts away as the next arrives", duration: 0.5 },
  { type: "zoom", name: "Zoom", about: "Fly through into the next scene", duration: 0.6 },
  { type: "push", name: "Push", about: "A fast camera pan", dir: true, duration: 0.7 },
  { type: "slats", name: "Slats", about: "Glass blinds turn over", dir: true, duration: 0.9 },
  { type: "mosaic", name: "Mosaic", about: "Tiles open from the middle", duration: 0.8 },
  { type: "iris", name: "Iris", about: "The next scene opens as a circle", duration: 0.8 },
  { type: "drop", name: "Drop", about: "The scene becomes a card and falls away", duration: 0.9 },
  { type: "sweep", name: "Sweep", about: "A soft edge passes across", dir: true, duration: 0.8 },
  { type: "fade", name: "Fade", about: "A plain crossfade", duration: 0.5 },
  { type: "cut", name: "Cut", about: "Straight to the next scene", duration: 0 },
];
