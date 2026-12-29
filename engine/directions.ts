/** What the music is told to do, and when. A film without directions of its own gets a first set from its scenes. */
import { uid, type Direction, type Film, type Moment } from "../shared/types.ts";
import type { Bar } from "./songs.ts";
import { layout } from "./timeline.ts";

/** Every kind of direction. `plays` is what Rollo's own band does for it and `says` is what a music model is told. A film that names a kind this list does not have still plays. */
export const KINDS: { id: string; name: string; hint: string; plays: Bar["kind"]; section: string; says: string }[] = [
  { id: "quiet", name: "Quiet", hint: "One instrument, alone", plays: "intro", section: "Intro", says: "Sparse, Quiet Lead Alone" },
  { id: "groove", name: "Groove", hint: "The beat, held back", plays: "verse", section: "Verse", says: "Groove Enters, Restrained" },
  { id: "hook", name: "Hook", hint: "The tune, full band", plays: "chorus", section: "Chorus", says: "Full Band, Main Hook" },
  { id: "break", name: "Break", hint: "Open and floating", plays: "bridge", section: "Bridge", says: "Open and Floating, Long Notes" },
  { id: "build", name: "Build", hint: "Rises into what comes next", plays: "break", section: "Build-Up", says: "Drums Fall Away, Riser, Snare Roll, Rising Tension" },
  { id: "drop", name: "Drop", hint: "Everything at full power", plays: "drop", section: "Drop", says: "Everything at Full Power, Huge Hook" },
  { id: "end", name: "End", hint: "One last hit, ringing out", plays: "end", section: "Outro", says: "Final Hit, Last Chord Rings Out" },
];
export const MOMENTS: { id: string; name: string; hint: string }[] = [
  { id: "hit", name: "Hit", hint: "One big accent" }, { id: "stop", name: "Stop", hint: "Silence, then back in" }, { id: "swell", name: "Swell", hint: "Rises to this point" },
];
export const kindOf = (id: string) => KINDS.find((k) => k.id === id) ?? { ...KINDS[1], id, name: id };
export const kindFor = (plays: Bar["kind"]) => KINDS.find((k) => k.plays === plays)!.id;

type Tied = { scene?: string; at: number };
/** Where a scene takes over the picture: the middle of the cut into it. */
export const cutsOf = (film: Pick<Film, "scenes">) => layout(film).slots.map((s, i, l) => ({ id: s.scene.id, t: i ? s.start + l[i - 1].overlap / 2 : 0 }));
/** The film time of something tied to a scene, or undefined when that scene is gone. */
export function timeOf(film: Pick<Film, "scenes">, x: Tied, cuts = cutsOf(film)): number | undefined { if (!x.scene) return x.at; const c = cuts.find((q) => q.id === x.scene); return c && Math.max(0, c.t + x.at); }
/** Ties a time to the scene that is on screen then. Within a blink of a cut it belongs to the scene that begins there. */
export function tie(film: Pick<Film, "scenes">, t: number): Tied { const c = cutsOf(film).filter((q) => q.t <= t + 0.12).at(-1); return c ? { scene: c.id, at: +(t - c.t).toFixed(3) } : { at: +t.toFixed(3) }; }

export type Placed = Direction & { t: number };
/** A film's own directions in the order they play. The first always starts the film. */
export function placed(film: Film): Placed[] {
  const cuts = cutsOf(film), l = (film.sound.directions ?? []).flatMap((d) => { const t = timeOf(film, d, cuts); return t === undefined ? [] : [{ ...d, t }]; }).sort((a, b) => a.t - b.t); if (l[0]) l[0].t = 0; return l;
}
export function moments(film: Film): (Moment & { t: number })[] { const cuts = cutsOf(film), { total } = layout(film); return (film.sound.moments ?? []).flatMap((m) => { const t = timeOf(film, m, cuts); return t === undefined || t >= total ? [] : [{ ...m, t }]; }).sort((a, b) => a.t - b.t); }
/** When a scene goes, what was tied to it moves on to the one that takes its place. */
export function retie(film: Film, gone: string): Film["sound"] {
  const i = film.scenes.findIndex((s) => s.id === gone), next = film.scenes[i + 1] ?? film.scenes[i - 1], s = film.sound; if (!next) return s; const last = !film.scenes[i + 1], fix = <T extends Tied>(l?: T[]) => l?.map((x) => (x.scene === gone ? { ...x, scene: next.id, at: last ? x.at : 0 } : x));
  return { ...s, ...(s.directions ? { directions: fix(s.directions) } : {}), ...(s.moments ? { moments: fix(s.moments) } : {}), ...(s.drop === gone ? { drop: undefined } : {}) };
}
export const direction = (film: Pick<Film, "scenes">, kind: string, t: number, more: Partial<Direction> = {}): Direction => ({ id: uid("d"), kind, ...tie(film, t), ...more });
