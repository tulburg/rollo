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
/** What the music does from here on, until the next one. It moves with its scene: `at` is seconds after that scene takes over the picture. */
export type Direction = { id: string; kind: string; scene?: string; at: number; /** In the person's own words. */ say?: string };
/** One point in time in the music. */
export type Moment = { id: string; kind: string; scene?: string; at: number };
/** A finished song, already cut to the film. It fits as long as the film still has the same `cut`. */
export type Take = { id: string; file: string; cut: string; /** The words it was made from. */ words?: string; /** How far the drop and the last hit are from where they belong, in seconds. */ drop: number; hit: number };
export type Sound = { music: MusicId; file?: string; musicVolume: number; effects: boolean; effectsVolume: number; /** The scene the music drops on, or "none". Without it, a scene a little past the middle. */ drop?: string;
  directions?: Direction[]; moments?: Moment[]; /** How the song should sound, in words. */ style?: string; takes?: Take[]; /** The take that plays. */ take?: string; /** Who plays the finished music. Left out: Rollo's band, or the maker of the takes an earlier film already has. */ model?: MusicModel };
export type MusicModel = "band" | "ace";
/** Parts of the product rebuilt from its own code, shared by every scene of one film. */
export type Kit = { css: string; parts: Record<string, string>; words?: Record<string, string>; pics?: Record<string, string> };
export type Film = {
  id: string; name: string; format: Format; theme: Theme; sound: Sound; scenes: Scene[]; assets: Asset[];
  kit?: Kit; /** The moment shown on its card: a scene, and seconds into it. */ cover?: { id: string; at: number }; /** The idea this film is built on, so the next film can have another one. */ concept?: string;
  project?: string; /** Set while Claude is still making it: what it is doing now. */ making?: string; /** The process making it, so a film left behind by a crash can be told from one still being made. */ maker?: number; /** Why Claude stopped, and whether it can go on from there. */ note?: string; paused?: boolean; updatedAt: number; rev: number;
};
export type FilmSummary = Pick<Film, "id" | "name" | "format" | "updatedAt" | "project"> & { film: Film };

export const SIZES: Record<Format, [number, number]> = { "16:9": [1920, 1080], "1:1": [1080, 1080], "4:5": [1080, 1350], "9:16": [1080, 1920] };
/** The moments of a scene that the timeline has pictures of, from its start to its end. */
export const THUMB_AT = [0.22, 0.33, 0.44, 0.55, 0.66, 0.77, 0.86, 0.94];
export const uid = (p = "") => p + Math.random().toString(36).slice(2, 9);
