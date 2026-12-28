import type { Film, Scene } from "../shared/types.ts";
import { clamp } from "./motion.ts";

export type Slot = { scene: Scene; i: number; start: number; end: number; /** seconds shared with the next scene */ overlap: number };

/** Scenes overlap for as long as their transition runs, so a film is shorter than the sum of its scenes. */
export function layout(film: Pick<Film, "scenes">): { slots: Slot[]; total: number } {
  const slots: Slot[] = [];
  let at = 0;
  film.scenes.forEach((scene, i) => {
    const next = film.scenes[i + 1];
    const overlap = !next || scene.out.type === "cut" ? 0 : Math.max(0, Math.min(scene.out.duration, scene.duration * 0.45, next.duration * 0.45));
    slots.push({ scene, i, start: at, end: at + scene.duration, overlap });
    at += scene.duration - overlap;
  });
  return { slots, total: slots.length ? slots[slots.length - 1].end : 0 };
}

export function active(slots: Slot[], t: number): { a?: Slot; b?: Slot; k: number } {
  if (!slots.length) return { k: 0 };
  let i = slots.findIndex((s) => t < s.end - s.overlap || s.i === slots.length - 1);
  // Inside an overlap the earlier scene is still on screen.
  for (let j = 0; j < slots.length - 1; j++) {
    const s = slots[j];
    if (s.overlap && t >= s.end - s.overlap && t < s.end) return { a: s, b: slots[j + 1], k: clamp((t - (s.end - s.overlap)) / s.overlap) };
  }
  if (i < 0) i = slots.length - 1;
  return { a: slots[i], k: 0 };
}
