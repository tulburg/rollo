import { Copy, Loader2, Plus, Search, Trash2 } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { FilmView } from "../engine/Film.tsx";
import { isOwn } from "../engine/registry.ts";
import { layout } from "../engine/timeline.ts";
import { SIZES, type Asset, type Film, type FilmSummary } from "../shared/types.ts";
import { api, fail, open, toast } from "./store.ts";
import { Button } from "./ui.tsx";

type Project = { path: string; name: string; tagline: string; icon?: string; shots: number };
const when = (t: number) => { const d = (Date.now() - t) / 60000; return d < 1 ? "just now" : d < 60 ? `${Math.floor(d)}m ago` : d < 1440 ? `${Math.floor(d / 60)}h ago` : `${Math.floor(d / 1440)}d ago`; };
export const urlOf = (f: Pick<Film, "id">) => (a: Asset) => `/files/${f.id}/${a.file}`;

/** A film's cover. It plays while the pointer is on it. */
/** A moment worth showing: the middle of a scene, never of a cut. */
function still(film: Film, at: number) { const { slots, total } = layout(film), c = slots.find((x) => x.scene.id === film.cover?.id); if (c) return c.start + Math.min(film.cover!.at, c.scene.duration - c.overlap - 0.02);
  const s = slots.find((x) => x.end > total * at); return s ? s.start + (s.scene.duration - s.overlap) * 0.62 : 0; }
export function Poster({ film, width = 300, play, at = 0.42 }: { film: Film; width?: number; play?: boolean; at?: number }) {
  const { total } = layout(film), rest = still(film, at), [t, set] = useState(rest), url = useMemo(() => urlOf(film), [film.id]), [W, H] = SIZES[film.format], w = Math.min(width, (width * 9) / 16 * (W / H));
  useEffect(() => { if (!play) return set(rest); let r = 0; const s = performance.now(), f = () => { set(((performance.now() - s) / 1000) % total); r = requestAnimationFrame(f); }; r = requestAnimationFrame(f); return () => cancelAnimationFrame(r); }, [play, total, rest]);
  if (!film.scenes.length) return null;
  return <FilmView film={film} t={t} url={url} width={w} still={!play} />;
}
function FilmCard({ s, reload }: { s: FilmSummary; reload: () => void }) {
  const [on, set] = useState(false), making = s.film.making, /* Stopped before Claude had designed anything counts too, or there would be no way on. */ stuck = !making && (s.film.paused || (!!s.film.note && !s.film.kit && !!s.film.project)), /* Made of the ready-made scenes Rollo no longer has. */ early = !making && !stuck && s.film.scenes.some((x) => !isOwn(x)), total = layout(s.film).total;
  return <div className="filmc" onPointerEnter={() => set(true)} onPointerLeave={() => set(false)}>
    <button type="button" className="open" disabled={!!making} onClick={() => open(s.id).catch(fail)}><div className="poster"><Poster film={s.film} play={on && !making} /></div>
      <div className="t"><b>{s.name}</b>{stuck ? <small className="paused">Paused. {s.film.note}</small> : early ? <small className="paused">From an early version</small> : making ? <small className="making"><Loader2 size={12} className="spin" /> {making}</small> : <small>{s.film.scenes.length} scenes, {total.toFixed(0)}s · {when(s.updatedAt)}</small>}</div></button>
    {(stuck || (early && s.film.project)) && <div className="go"><Button kind="line" onClick={() => api(`films/${s.id}/continue`, { method: "POST" }).then(reload, fail)}>{early ? "Have it designed" : "Continue"}</Button></div>}
    {!making && <div className="acts"><Button icon={<Copy size={16} />} aria-label={`Duplicate ${s.name}`} data-tip="Duplicate" onClick={() => api(`films/${s.id}/copy`, { method: "POST" }).then(reload, fail)} /><Button className="bad" icon={<Trash2 size={16} />} aria-label={`Move ${s.name} to the trash`} data-tip="Move to trash" onClick={() => { if (confirm(`Move “${s.name}” to Rollo's trash? Exported videos stay.`)) api(`films/${s.id}`, { method: "DELETE" }).then(reload, fail); }} /></div>}
  </div>;
}
export function Home() {
  const [films, setFilms] = useState<FilmSummary[] | null>(null), [projects, setProjects] = useState<Project[] | null>(null), [q, setQ] = useState(""), [busy, setBusy] = useState(""), [claude, setClaude] = useState(true), top = useRef<HTMLDivElement>(null);
  const load = () => api<FilmSummary[]>("films").then(setFilms, (e) => { setFilms([]); fail(e); });
  useEffect(() => { void load(); api("projects").then(setProjects, () => setProjects([])); api("status").then((s) => setClaude(s.claude)).catch(() => {}); }, []);
  const making = films?.some((f) => f.film.making);
  // While Claude works, the card says what it is doing; when it is done the film is simply there.
  useEffect(() => { if (!making) return; const t = setInterval(() => api<FilmSummary[]>("films").then((n) => { for (const f of n) { const was = films?.find((x) => x.id === f.id)?.film.making; if (was && !f.film.making) { const { note, paused } = f.film; toast(paused ? `${f.name} is paused. ${note}` : note ? `Claude could not finish ${f.name}. Continue picks it up again.` : `${f.name} is ready`, { bad: !!note }); } } setFilms(n); }).catch(() => {}), 1500); return () => clearInterval(t); }, [making, films]);
  const make = async (p?: Project) => { if (busy) return; setBusy(p?.path ?? "blank"); try { const f = await api<Film>("films", { body: p ? { path: p.path } : {} }); if (f.making) { await load(); top.current?.scrollTo({ top: 0, behavior: "smooth" }); } else await open(f.id); } catch (e) { fail(e); } finally { setBusy(""); } };
  const shown = projects?.filter((p) => (p.name + " " + p.tagline).toLowerCase().includes(q.trim().toLowerCase()));
  return <div className="home" ref={top}>
    <div className="bar" data-tauri-drag-region><h1>Rollo</h1><div><Button kind="line" icon={<Plus size={16} />} busy={busy === "blank"} onClick={() => make()}>Blank film</Button></div></div>
    <main>
      {films && films.length > 0 && <section><div className="head2"><h2>Films</h2></div><div className="films">{films.map((f) => <FilmCard key={f.id} s={f} reload={load} />)}</div></section>}
      <section><div className="head2"><div><h2>Make a film about</h2><p>{claude ? "Pick a project. Claude reads how it is built, rebuilds its interface and designs every scene for it. Takes about 30 minutes." : "Pick a project to get a first cut. Install Claude Code to have it directed for you."}</p></div><label className="ask"><Search size={16} /><input className="input" placeholder="Search projects" aria-label="Search projects" value={q} onChange={(e) => setQ(e.target.value)} /></label></div>
        {!projects ? <div className="void"><Loader2 size={16} className="spin" />Reading your Developer folder</div> : shown!.length ? <div className="projs">{shown!.map((p) => <button type="button" className="proj" key={p.path} disabled={!!busy} aria-busy={busy === p.path} onClick={() => make(p)}>{p.icon ? <img src={`/api/peek?path=${encodeURIComponent(p.icon)}`} alt="" loading="lazy" /> : <span className="mono">{p.name[0].toUpperCase()}</span>}<span style={{ minWidth: 0 }}><b>{p.name}</b><p>{p.tagline || p.path.split("/").pop()}</p></span>{busy === p.path ? <Loader2 size={16} className="spin" /> : <small>{p.shots ? `${p.shots} ${p.shots === 1 ? "picture" : "pictures"}` : "No pictures"}</small>}</button>)}</div>
          : <div className="void">{q ? `No project matches “${q}”.` : "No projects found in ~/Developer."}{q && <Button kind="line" onClick={() => setQ("")}>Clear search</Button>}</div>}
      </section>
    </main>
  </div>;
}
