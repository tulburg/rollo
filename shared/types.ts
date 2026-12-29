/** The film document. One JSON file per film; the preview, the export and any agent all read this shape. */
export type Format = "16:9" | "1:1" | "4:5" | "9:16";
export type Tone = "light" | "dark" | "accent";
export type Backdrop = "studio" | "plain" | "dots" | "grid" | "aura";
export type FontId = "inter" | "geist" | "bricolage" | "space" | "serif";
export type MusicId = "none" | "drift" | "pulse" | "bright" | "night" | "bounce" | "rush" | "grand" | "file";

export type Point = { x: number; y: number };
export type Asset = {
  id: string; name: string; file: string; kind: "image" | "video"; w: number; h: number;
  duration?: number; dark?: boolean; icon?: boolean;
  /** Most interesting spots, 0..1, strongest first. Found when the file is imported. */
  focus?: Point[];
  /** 0..1: how much is going on in the picture. Near-empty screens score low. */
  detail?: number;
};

export type TransitionType = "flow" | "zoom" | "push" | "slats" | "mosaic" | "iris" | "drop" | "sweep" | "fade" | "cut";
export type Transition = { type: TransitionType; duration: number; dir?: "left" | "right" | "up" | "down" };
export type Scene = {
  id: string; type: string; duration: number; tone: Tone;
  props: Record<string, any>;
  /** How this scene hands over to the next one. */
  out: Transition;
};
export type Theme = { accent: string; font: FontId; backdrop: Backdrop; grain: boolean };
export type Sound = { music: MusicId; file?: string; musicVolume: number; effects: boolean; effectsVolume: number; /** The scene the music drops on, or "none". Without it, a scene a little past the middle. */ drop?: string };
/** Parts of the product rebuilt from its own code, shared by every scene of one film. */
export type Kit = { css: string; parts: Record<string, string>; words?: Record<string, string>; pics?: Record<string, string> };
export type Film = {
  id: string; name: string; format: Format; theme: Theme; sound: Sound; scenes: Scene[]; assets: Asset[];
  kit?: Kit; /** The moment shown on its card: a scene, and seconds into it. */ cover?: { id: string; at: number }; /** The idea this film is built on, so the next film can have another one. */ concept?: string;
  project?: string; /** Set while Claude is still making it: what it is doing now. */ making?: string; /** The process making it, so a film left behind by a crash can be told from one still being made. */ maker?: number; /** Why Claude stopped, and whether it can go on from there. */ note?: string; paused?: boolean; updatedAt: number; rev: number;
};
export type FilmSummary = Pick<Film, "id" | "name" | "format" | "updatedAt" | "project"> & { film: Film };

export const SIZES: Record<Format, [number, number]> = { "16:9": [1920, 1080], "1:1": [1080, 1080], "4:5": [1080, 1350], "9:16": [1080, 1920] };
export const uid = (p = "") => p + Math.random().toString(36).slice(2, 9);
