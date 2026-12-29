/** The timeline's pictures, asked for as they come into view. A scene keeps its last picture until the new one is there. */
import { useSyncExternalStore } from "react";
import { THUMB_AT, type Film, type Scene } from "../shared/types.ts";
import { api, flush, get } from "./store.ts";

type Pic = { url: string; of: unknown[] };
const pics = new Map<string, Pic>(), want = new Map<string, { film: string; id: string; i: number }>(), subs = new Set<() => void>(); let timer: Timer | undefined, busy = false, misses = 0;
/** What a picture shows. The length is left out on purpose. */
const looks = (f: Film, s: Scene) => [s.props, s.tone, s.props.made ? 0 : s.duration, f.theme, f.kit, f.format];
const same = (a: unknown[], b: unknown[]) => a.every((x, i) => x === b[i]);
const name = (film: string, id: string, i: number) => `${film}/${id}/${i}`;

async function fetchSome() {
  if (busy) return; const film = get().film, mine = film ? [...want].filter(([, w]) => w.film === film.id && film.scenes.some((s) => s.id === w.id)).slice(0, 12) : []; if (!film || !mine.length) return want.clear(); busy = true;
  for (const [k] of mine) want.delete(k);
  try {
    await flush(); const now = get().film; if (now?.id !== film.id) return;
    const got = await api<Record<string, string>>(`films/${now.id}/thumbs`, { body: { want: mine.map(([, w]) => ({ id: w.id, i: w.i })) } }); misses = 0;
    // The picture has to be in memory before it is shown, or the card would blink.
    await Promise.all(Object.entries(got).map(async ([k, f]) => { const url = `/thumbs/${f}`, img = new Image(); img.src = url; await img.decode().catch(() => {}); const [id, i] = k.split("/"), s = now.scenes.find((x) => x.id === id)!; pics.set(name(now.id, id, +i), { url, of: looks(now, s) }); }));
  } catch { misses++; } finally { busy = false; subs.forEach((f) => f()); if (want.size && misses < 3) timer = setTimeout(fetchSome, misses ? 1500 : 0); }
}
/** The picture for a scene, an older one while it is being drawn, or nothing yet. "live" means pictures cannot be made here, so the scene has to show itself. */
export function usePic(film: Film, scene: Scene, i: number): { url?: string; live: boolean } {
  const p = useSyncExternalStore((c) => (subs.add(c), () => subs.delete(c)), () => pics.get(name(film.id, scene.id, i))), failed = useSyncExternalStore((c) => (subs.add(c), () => subs.delete(c)), () => misses >= 3);
  if (!failed && !(p && same(p.of, looks(film, scene)))) { const k = name(film.id, scene.id, i); if (!want.has(k)) { want.set(k, { film: film.id, id: scene.id, i }); clearTimeout(timer); timer = setTimeout(fetchSome, p ? 350 : 30); } }
  // Until it is there, the nearest picture of the same scene stands in for it.
  let near = p; for (let d = 1; !near && d < THUMB_AT.length; d++) near = pics.get(name(film.id, scene.id, i - d)) ?? pics.get(name(film.id, scene.id, i + d));
  return { url: near?.url, live: failed && !near };
}
