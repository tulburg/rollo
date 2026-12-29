/** The song of a film as sheet music, for a player that is not Rollo's own synthesizer: the same tune, chords and bars, so the same drop on the same cut. */
import type { Film } from "../shared/types.ts";
import { BOOK, chordAt, note, shape } from "./songs.ts";
import { kindOf } from "./directions.ts";
import { layout } from "./timeline.ts";

/** Words for the model, on one line and without the brackets that mark its sections. */
const words = (x?: string, most = 240) => (x ?? "").replace(/[\[\]\s]+/g, " ").trim().slice(0, most);
/** What each song should sound like when real players and a real studio make it. */
export const SOUND: Record<string, string> = {
  pulse: "Warm late-night deep house, instrumental. Round analog bass, soft punchy kick, crisp shaker and congas, dusty Rhodes chords through tape, a hummed wordless vocal hook doubled by a muted pluck. Wide, polished, modern mix with deep clean low end and airy highs. Confident and smooth.",
  bright: "Sunny modern indie pop, instrumental. Marimba and felt piano carry a catchy whistled hook over live hand claps, tight dry drums, bouncy electric bass and strummed acoustic guitar. Playful, optimistic, organic instruments, crisp close-miked recording, polished commercial mix.",
  bounce: "Tight nu-funk, instrumental. Slapped bass guitar, muted wah guitar, crisp live drums with ghost notes, congas, Rhodes stabs and a punchy horn section. Cheeky, confident, danceable. Real players in a dry room, punchy modern mix.",
  rush: "Euphoric cinematic festival electronic, instrumental. Intimate felt piano opens, pulsing plucks and a driving sidechained bass build tension, then a huge drop with wide layered synth chords, punchy kick and claps, soaring lead melody and brass. Premium product-launch film energy, deep sub bass, sparkling highs, polished modern master.",
  grand: "Epic modern orchestral trailer score, instrumental. Solo felt piano grows into spiccato strings, warm low brass, soaring violins and thunderous taiko and tom hits. Recorded in a large concert hall, emotional and triumphant, wide dynamic range, deep sub impacts.",
  night: "Moody downtempo electronica, instrumental. Deep sub bass, a haunting glass bell motif, dusty Rhodes, airy choir pads, crisp trap-style hats and a heavy laid-back snare. Nocturnal, elegant, spacious, detailed ear candy, polished modern mix.",
  drift: "Warm lo-fi neo-soul, instrumental. Close-miked felt piano with audible hammers, fingerpicked nylon guitar, soft brushed drums behind the beat, round upright bass and gentle strings. Intimate, unhurried, organic, tape warmth, beautifully recorded.",
};
const SHARP = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"], FLAT = ["C", "Db", "D", "Eb", "E", "F", "Gb", "G", "Ab", "A", "Bb", "B"], mod = (x: number) => ((x % 12) + 12) % 12;
/** Notes written so that a key reads naturally, with a sign on every note the key does not already change. */
function speller(home: number, minor: boolean) {
  const major = mod(home + (minor ? 3 : 0)), flat = [5, 10, 3, 8, 1].includes(major), /* Six sharps: the note below the home note is an E sharp, not another F. */ names = flat ? FLAT : major === 6 ? SHARP.with(5, "E#") : SHARP, signed = new Map([0, 2, 4, 5, 7, 9, 11].map((x) => names[mod(major + x)]).map((n) => [n[0], n.slice(1)]));
  return { name: (m: number) => names[mod(m)], abc: (m: number) => { const n = names[mod(m)], sign = n.slice(1), own = signed.get(n[0]) ?? "", mark = sign === own ? "" : sign === "#" ? "^" : sign === "b" ? "_" : "=", oct = Math.floor(m / 12) - 5; return mark + (oct >= 1 ? n[0].toLowerCase() + "'".repeat(oct - 1) : n[0] + ",".repeat(-oct)); } };
}
export type Score = { abc: string; caption: string; parts: string; bpm: number; key: string; /** Seconds the whole piece must last. */ duration: number; /** When the drop has to land, or 0. */ drop: number; /** When the last hit has to land. */ hit: number; bar: number; bars: number };
export function scoreOf(film: Film): Score | null {
  const s = shape(film); if (!s) return null; const S = BOOK[s.id], { total } = layout(film), minor = S.scale[2] === 3, home = S.home + s.key, sp = speller(home, minor), n = Math.ceil((total - s.from) / s.bar - 0.05), tune: string[] = [];
  const chord = (c: number) => { const [r, t, f] = [0, 2, 4].map((x) => note(S, s.key, c + x)); return sp.name(r) + (f - r === 6 ? "dim" : t - r === 3 ? "m" : ""); };
  for (let b = 0; b < n; b++) {
    const x = s.bars[b], c = chordAt(s, Math.min(b, s.bars.length - 1)), at: [number, number, number][] = [];
    if (x && (x.kind === "chorus" || x.kind === "drop" || x.kind === "intro" || (x.kind === "verse" && x.i % 4 === 3))) for (const [st, deg, len] of S.tune) if (Math.floor(st / 16) === x.i % 4) at.push([st % 16, note(S, s.key, deg) + S.tuneAt, len]);
    if (x?.kind === "break") for (const [st, deg, len] of S.tune) if (Math.floor(st / 16) === (x.i + 2) % 4 && st % 8 === 0) at.push([st % 16, note(S, s.key, deg) + S.tuneAt, Math.max(4, len)]);
    if (x?.kind === "bridge") at.push([0, note(S, s.key, c + 4) + S.tuneAt, 16]); if (x?.kind === "end") at.push([0, home + S.tuneAt, 16]);
    let out = "", now = 0; at.sort((p, q) => p[0] - q[0]).forEach(([st, m, len], i) => { while (m > 84) m -= 12; while (m < 55) m += 12; if (st > now) out += `z${st - now} `; const end = Math.min(16, at[i + 1]?.[0] ?? 16, st + len); out += `${sp.abc(m)}${end - st} `; now = end; }); if (now < 16) out += `z${16 - now} `;
    tune.push(`"${chord(c)}"${out.trim()}`);
  }
  // The person's own words go first. They know what they want to hear there.
  const parts = s.parts.map((p) => { const k = kindOf(p.kind), say = words(p.say); return `[${k.section} - ${say || k.says}]`; });
  const key = `${sp.name(home)} ${minor ? "minor" : "major"}`, bpm = Math.round(s.bpm);
  const lines: string[] = []; for (let i = 0; i < tune.length; i += 4) lines.push(tune.slice(i, i + 4).join(" | ") + " |");
  return { abc: `X:1\nM:4/4\nL:1/16\nQ:1/4=${bpm}\nK:${key}\n${lines.join("\n")}\n`, caption: words(film.sound.style, 900) ? `${words(film.sound.style, 900)} Instrumental.` : SOUND[s.id], parts: parts.join("\n\n"), bpm, key, duration: total, drop: s.peak > 0 ? s.from + s.peak * s.bar : 0, hit: s.hit, bar: s.bar, bars: n };
}
