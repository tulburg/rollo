/** Cuts a song to a film. A music model keeps a steady beat but decides for itself where its drop and its ending are, so the beat is found, the tempo is matched, and whole beats are left out or repeated until both are on their cuts. */
export type Stereo = { L: Float32Array; R: Float32Array };
export type Want = { /** Seconds of one beat. */ beat: number; /** When the drop belongs, or 0 for a song without one. */ drop: number; hit: number; total: number };
export type Fit = { song: Stereo; /** Distance from the cut, in seconds, measured in the finished song. */ drop: number; hit: number; /** How strongly it lands, 0 or less when it does not. */ punch: number; ending: number; /** Beats left out or repeated. */ moved: number; /** Where they were in the song as it was made. */ was: [number, number]; pieces: number; /** What each meter heard: the drop twice, then the last hit twice. */ heard: [number, number, number, number] };
const SR = 44100, H = 128, FPS = SR / H;

/** How loud the low end, the top and everything are, 345 times a second, and how suddenly that grows. */
function listen({ L, R }: Stereo) {
  const n = Math.floor(L.length / H), low = new Float32Array(n), high = new Float32Array(n), all = new Float32Array(n), k = 1 - Math.exp((-2 * Math.PI * 150) / SR), q = 1 - Math.exp((-2 * Math.PI * 4000) / SR); let a = 0, b = 0, c = 0;
  for (let i = 0; i < n; i++) { let l = 0, h = 0, e = 0; for (let j = i * H; j < (i + 1) * H; j++) { const x = (L[j] + R[j]) / 2; a += (x - a) * k; b += (a - b) * k; c += (x - c) * q; l += b * b; h += (x - c) ** 2; e += x * x; } low[i] = l / H; high[i] = h / H; all[i] = e / H; }
  const db = (e: number) => 10 * Math.log10(e + 1e-7), jump = (e: Float32Array) => { const o = new Float32Array(n); for (let i = 4; i < n; i++) o[i] = Math.max(0, Math.min(24, db(e[i]) - db(e[i - 4]))); return o; }, jl = jump(low), jh = jump(high), on = jl.map((v, i) => v + 0.6 * jh[i]);
  const mean = (e: Float32Array, from: number, to: number) => { let s = 0, m = 0; for (let i = Math.max(0, Math.round(from * FPS)); i < Math.min(n, to * FPS); i++) { s += e[i]; m++; } return db(m ? s / m : 0); };
  return { n, low, high, all, on, mean, long: n / FPS };
}
type Heard = ReturnType<typeof listen>;
/** The steady beat: its length, and where the first one is. */
export function beatOf(h: Heard, beat: number): { beat: number; at: number; clear: number } {
  let avg = 0; for (const v of h.on) avg += v / h.n; const line = (T: number, step: number) => { let best = 0, at = 0; for (let q = 0; q < T; q += step) { let s = 0, c = 0; for (let t = q; t < h.n - 1; t += T) { const i = Math.round(t); s += Math.max(h.on[i], h.on[i + 1] ?? 0, h.on[i - 1] ?? 0); c++; } s /= c; if (s > best) { best = s; at = q; } } return { best, at }; };
  let top = { best: 0, at: 0, T: beat * FPS }; const look = (from: number, to: number, by: number, step: number) => { for (let r = from; r <= to; r += by) { const T = beat * r * FPS, x = line(T, step); if (x.best > top.best) top = { ...x, T }; } };
  look(0.95, 1.05, 0.0005, 3); const mid = top.T / FPS / beat; top.best = 0; look(mid - 0.0006, mid + 0.0006, 0.00005, 1); return { beat: top.T / FPS, at: top.at / FPS, clear: top.best / avg };
}
/** The very moment a sound starts, near a time. */
function onset(h: Heard, t: number, reach: number): number { let best = -1, at = t; for (let i = Math.max(1, Math.round((t - reach) * FPS)); i <= Math.min(h.n - 1, (t + reach) * FPS); i++) { const v = h.on[i] * (1 - 0.25 * Math.abs(i / FPS - t) / reach); if (v > best) { best = v; at = i / FPS; } } return at; }
/** When something really starts near a time: of the strong starts within a fifth of a second, the nearest. */
function started(h: Heard, t: number): number { const a = Math.max(1, Math.round((t - 0.2) * FPS)), b = Math.min(h.n - 2, Math.round((t + 0.2) * FPS)); let top = 0, at = t + 0.2; for (let i = a; i <= b; i++) top = Math.max(top, h.on[i]); for (let i = a; i <= b; i++) if (h.on[i] >= top * 0.65 && h.on[i] >= h.on[i - 1] && h.on[i] >= h.on[i + 1] && Math.abs(i / FPS - t) < Math.abs(at - t)) at = i / FPS; return at; }
/** The same question asked another way: where the sound itself steps up the most. A soft hit can fool either answer, so both have to agree. */
function stepped({ L, R }: Stereo, t: number): number {
  const a = Math.max(0, Math.round((t - 0.2) * SR)), n = Math.round(0.4 * SR), sum = new Float64Array(n + 1); for (let i = 0; i < n; i++) { const x = ((L[a + i] ?? 0) + (R[a + i] ?? 0)) / 2; sum[i + 1] = sum[i] + x * x; } const mean = (from: number, to: number) => { const i = Math.max(0, Math.round((from - t + 0.2) * SR)), j = Math.min(n, Math.round((to - t + 0.2) * SR)); return (sum[j] - sum[i]) / Math.max(1, j - i); };
  let best = 0, at = t; for (let u = t - 0.15; u < t + 0.15; u += 0.002) { const r = mean(u, u + 0.03) / (mean(u - 0.04, u - 0.002) + 3e-4 + mean(t - 0.2, t + 0.2) * 0.02); if (r > best) { best = r; at = u; } } return at;
}
const punchAt = (h: Heard, t: number, beat: number) => h.mean(h.low, t, t + beat * 2) - h.mean(h.low, t - beat * 2, t - 0.03) + 0.5 * (h.mean(h.all, t, t + beat * 8) - h.mean(h.all, t - beat * 8, t - 0.03));

/** The last hit: the last strong beat after which the song only rings out. */
function endings(h: Heard, beats: number[], beat: number, after: number): { t: number; s: number }[] {
  const res: { t: number; s: number }[] = []; for (const t of beats) {
    if (t < after || t > h.long - beat) continue; const hit = h.mean(h.all, t, t + beat * 0.75), later = h.mean(h.all, t + beat * 2, t + beat * 6), next = h.mean(h.low, t + beat, t + beat * 5), here = h.mean(h.low, t, t + beat * 0.5), i = Math.round(t * FPS), on = Math.max(...h.on.slice(Math.max(0, i - 8), i + 9));
    // Nothing may strike again as hard as this did.
    let again = 0; for (let j = Math.round((t + beat * 0.8) * FPS); j < Math.min(h.n, (t + beat * 12) * FPS); j++) if (h.on[j] > on * 0.7 && 10 * Math.log10(h.all[j] + 1e-7) > hit - 7) again++;
    const s = Math.min(12, hit - later) + 0.5 * Math.min(14, here - next) + Math.min(12, on * 0.4) - Math.min(20, again * 0.8) + Math.min(0, hit + 34) * 0.5; res.push({ t, s });
  } return res.sort((a, b) => b.s - a.s).slice(0, 4);
}

/** Two places in the song that sound alike, so that one can continue as the other: `gap` beats apart, both inside the stretch. */
function seam(h: Heard, beats: number[], gap: number, from: number, to: number, beat: number): number {
  let best = 1e9, at = -1; const ft = (t: number) => { const o: number[] = []; for (let k = -4; k < 4; k++) o.push(h.mean(h.low, t + (k * beat) / 2, t + ((k + 1) * beat) / 2), h.mean(h.high, t + (k * beat) / 2, t + ((k + 1) * beat) / 2), h.mean(h.all, t + (k * beat) / 2, t + ((k + 1) * beat) / 2)); return o; };
  for (let i = 0; i + gap < beats.length; i++) { const a = beats[i], b = beats[i + gap]; if (a < from || b > to) continue; const x = ft(a), y = ft(b); let c = 0; for (let k = 0; k < x.length; k++) c += Math.abs(x[k] - y[k]); /* Four beats make a bar, so jumps of whole bars are heard least. */ if (c < best) { best = c; at = i; } } return at;
}
type Piece = [number, number];
/** Makes the stretch from `a` to `b` last `want` seconds, by leaving out or repeating whole beats inside it. What is left over is under a beat. */
function resize(h: Heard, beats: number[], a: number, b: number, want: number, beat: number): { pieces: Piece[]; moved: number } {
  let pieces: Piece[] = [[a, b]], moved = 0; const long = () => pieces.reduce((s, [x, y]) => s + y - x, 0);
  for (let go = 0; go < 24; go++) {
    const over = Math.round((long() - want) / beat); if (!over) break; const big = pieces.reduce((m, p, i) => (p[1] - p[0] > pieces[m][1] - pieces[m][0] ? i : m), 0), [x, y] = pieces[big], room = Math.floor((y - x) / beat) - 4; if (room < 1) break;
    const gap = Math.min(Math.abs(over), Math.max(1, over > 0 ? room : Math.min(room, 16))), whole = gap >= 4 && Math.abs(over) !== gap ? gap - (gap % 4) : gap, i = seam(h, beats, whole, x + beat * 1.5, y - beat * 1.5, beat); if (i < 0) break; const p = beats[i], q = beats[i + whole];
    pieces.splice(big, 1, ...(over > 0 ? ([[x, p], [q, y]] as Piece[]) : ([[x, q], [p, y]] as Piece[]))); moved += whole;
  } return { pieces, moved };
}
/** Joins pieces of a song, each starting where the last one ends, with a blend too short to hear. `at` is when each has to start. */
function join(s: Stereo, pieces: { from: number; to: number; at: number }[], total: number): Stereo {
  const n = Math.ceil(total * SR), out = { L: new Float32Array(n), R: new Float32Array(n) }, F = Math.round(SR * 0.012), lead = Math.round(SR * 0.014);
  pieces.forEach((p, k) => {
    // The blend sits just before the beat, so that the beat itself is never touched.
    const first = !k, o = Math.round(p.at * SR) - (first ? 0 : lead), a = Math.round(p.from * SR) - (first ? 0 : lead), next = pieces[k + 1], end = next ? Math.round(next.at * SR) - lead + F : n;
    for (let i = 0; o + i < end && o + i < n; i++) { const j = a + i; if (o + i < 0) continue; const up = first ? Math.min(1, i / (p.from > 0.05 ? SR * 0.35 : 60)) : Math.min(1, i / F), left = next ? Math.min(1, (end - (o + i)) / F) : 1, g = Math.sin((up * Math.PI) / 2) * Math.sin((left * Math.PI) / 2); out.L[o + i] += (s.L[j] ?? 0) * g; out.R[o + i] += (s.R[j] ?? 0) * g; }
  }); return out;
}
/** The tempo of a raw song next to the one that is wanted. The caller stretches the song by this before it is cut. */
export const speed = (raw: Stereo, beat: number) => { const b = beatOf(listen(raw), beat); return { rate: b.beat / beat, clear: b.clear }; };

/** A fit is right when both land within this many seconds of their cuts. */
export const NEAR = 0.05;
export const lands = (f: Fit) => Math.abs(f.drop) <= NEAR && Math.abs(f.hit) <= NEAR && f.punch > 2 && f.ending > 6;
/** How good a fit is: one that lands beats any that does not, then the strongest with the fewest cuts in it. */
export const worth = (f: Fit) => (lands(f) ? 100 : 0) + Math.min(18, f.punch) + Math.min(20, f.ending) * 0.6 - f.moved * 0.2 - f.pieces * 0.8 - (Math.abs(f.drop) + Math.abs(f.hit)) * 60;

export function fit(raw: Stereo, w: Want): Fit | null {
  const h = listen(raw), { beat, at } = beatOf(h, w.beat), beats: number[] = []; for (let t = at; t < h.long; t += beat) beats.push(t);
  // The drop is a beat with a big step up, more likely near where it was asked for. A song has several, so the best few are tried.
  const guess = Math.min(h.long * 0.8, (w.drop * h.long) / Math.max(1, w.total + 1)), drops: { t: number; s: number }[] = [];
  if (w.drop) { const all = beats.filter((t) => t >= beat * 8 && t <= h.long - beat * 10).map((t) => ({ t, s: punchAt(h, t, beat) - (Math.abs(t - guess) / h.long) * 22 })).sort((a, b) => b.s - a.s); for (const x of all) if (drops.length < 6 && !drops.some((d) => Math.abs(d.t - x.t) < beat * 1.5)) drops.push(x); } else drops.push({ t: 0, s: 0 });
  const all: { f: Fit; D: number; E: { t: number; s: number } }[] = []; for (const D of drops) for (const E of endings(h, beats, beat, Math.max(D.t + beat * 6, h.long * 0.4))) { const f = cut(raw, h, beats, beat, w, D.t, E); if (f) all.push({ f, D: D.t, E }); }
  // The best few are lined up by ear: moved by what either meter heard, and measured again.
  let best: Fit | null = null; for (const x of all.sort((a, b) => worth(b.f) - worth(a.f)).slice(0, 9)) { let f = x.f, nd = 0, ne = 0; for (let go = 0; go < 3 && Math.max(Math.abs(f.drop), Math.abs(f.hit)) > 0.012; go++) { let next: Fit | null = null, by = [nd, ne]; for (const k of [0, 1]) { const d = nd + (Math.abs(f.drop) > 0.012 ? f.heard[k] : 0), e = ne + (Math.abs(f.hit) > 0.012 ? f.heard[2 + k] : 0); if (Math.abs(d) > 0.16 || Math.abs(e) > 0.16) continue; const g = cut(raw, h, beats, beat, w, x.D, x.E, d, e); if (g && (!next || off(g) < off(next))) { next = g; by = [d, e]; } } if (!next || off(next) >= off(f) - 0.001) break; f = next; [nd, ne] = by; } if (!best || worth(f) > worth(best)) best = f; }
  return best;
}
const off = (f: Fit) => Math.abs(f.drop) + Math.abs(f.hit), far = (a: number, b: number) => (Math.abs(a) > Math.abs(b) ? a : b);
function cut(raw: Stereo, h: Heard, beats: number[], beat: number, w: Want, D: number, E: { t: number; s: number }, nd = 0, ne = 0): Fit | null {
  const d = D ? onset(h, D, 0.045) + nd : 0, e = onset(h, E.t, 0.045) + ne, pieces: { from: number; to: number; at: number }[] = []; let now = 0;
  const lay = (l: Piece[], start: number) => { now = start; for (const [from, to] of l) { pieces.push({ from, to, at: now }); now += to - from; } };
  /** A stretch of the song made as long as it has to be. What is left over comes off its front, or is a breath before it. */
  const part = (from: number, to: number, start: number, end: number, open: boolean) => { const want = end - start, spare = to - from - want, r = open && spare >= 0 && spare < beat * 4 ? { pieces: [[from, to]] as Piece[], moved: 0 } : resize(h, beats, from, to, want, beat), off = r.pieces.reduce((s, [x, y]) => s + y - x, 0) - want; if (open && off > 0) r.pieces[0] = [r.pieces[0][0] + off, r.pieces[0][1]]; if (Math.abs(off) > beat * 1.1 && !(open && off > 0)) return -1; lay(r.pieces, open ? start + Math.max(0, -off) : start); return r.moved; };
  const one = D ? part(0, d, 0, w.drop, true) : 0, two = part(d, e, D ? w.drop : 0, w.hit, !D); if (one < 0 || two < 0) return null;
  pieces.push({ from: e, to: h.long, at: w.hit });
  const song = join(raw, pieces, w.total + 0.05), z = listen(song), heard: Fit["heard"] = [w.drop ? started(z, w.drop) - w.drop : 0, w.drop ? stepped(song, w.drop) - w.drop : 0, started(z, w.hit) - w.hit, stepped(song, w.hit) - w.hit];
  return { song, heard, /* The meter that is less happy counts. */ drop: far(heard[0], heard[1]), hit: far(heard[2], heard[3]), punch: w.drop ? punchAt(z, w.drop, beat) : 6, ending: E.s, moved: one + two, was: [d, e], pieces: pieces.length };
}
