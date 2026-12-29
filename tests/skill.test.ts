import { describe, expect, test } from "bun:test";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { rule, SKILL } from "../server/rules.ts";
import { codeOf, kitFrom, lint, lintKit, parse, planFaults, sections } from "../server/studio.ts";
import { KINDS } from "../engine/own.tsx";
import { SONGS } from "../engine/songs.ts";
import type { Film } from "../shared/types.ts";

const film = { id: "f1", name: "Steep", format: "16:9", assets: [], scenes: [] } as unknown as Film, blocks = [...readFileSync(join(SKILL, "references/example.md"), "utf8").matchAll(/```(?:\w+)?\n([\s\S]*?)\n```/g)].map((m) => m[1]);
describe("reading answers", () => {
  test("plain, fenced and in prose", () => { for (const s of ['{"a":[1,2]}', 'Here [is] it:\n```json\n{"a":[1,2]}\n```\nDone', '{"a":[1,2,],}']) expect(parse(s, null)).toEqual({ a: [1, 2] }); });
  test("line breaks and quotes inside text", () => { expect(parse('{"a":"one\ntwo","b":"press "Save", then wait","c":"x"}', null)).toEqual({ a: "one\ntwo", b: 'press "Save", then wait', c: "x" }); expect(parse('{"css":"a\\"b"}', null)).toEqual({ css: 'a"b' }); });
  test("what is not an answer is refused", () => { expect(parse("I could not do it", null)).toBe(null); expect(parse('{"a":', null)).toBe(null); });
});
describe("the skill", () => {
  test("every file it points to is there", () => { for (const f of ["SKILL.md"]) for (const m of readFileSync(join(SKILL, f), "utf8").matchAll(/\]\((references\/[^)]+)\)/g)) expect(existsSync(join(SKILL, m[1]))).toBe(true); expect(existsSync(join(SKILL, "scripts/rollo"))).toBe(true); });
  test("the app has every rule it asks for", () => { for (const n of ["craft", "plan", "format", "parts", "recipes", "review", "sound"]) expect(rule(n).length).toBeGreaterThan(800); });
  test("its example is a scene that works", () => { const kit = kitFrom(sections(blocks[1])), code = codeOf(sections(blocks[2]))!, plan = JSON.parse(blocks[0]); expect(lintKit(kit, { parts: plan.parts.map((name: string) => ({ name })) })).toEqual([]); const f = { ...film, kit }; expect(lint(f, { id: "s1", type: "own", duration: plan.duration, tone: "light", out: plan.out, props: { ...code, "w:headline": code.words!.headline } })).toEqual([]); expect(code.cues!.every((q) => q.t < plan.duration)).toBe(true); });
  test("every song and sound it teaches exists, and none is left out", () => { const t = readFileSync(join(SKILL, "references/sound.md"), "utf8"), rows = [...t.matchAll(/^\| ([a-z]+) \|/gm)].map((m) => m[1]); expect(rows.sort()).toEqual([...SONGS, ...KINDS].sort() as string[]); });
  test("the peak has to be a real scene in the middle", () => { const p = (peak: any) => planFaults({ product: "x", concept: "y", object: "z", theme: { accent: "#112233" }, parts: [], scenes: [{}, {}, {}], peak }, { readme: "" }, film).some((x) => x.startsWith("peak")); expect([1, 2, 3, "a", undefined].map(p)).toEqual([true, false, true, true, false]); });
  test("holes in a plan are named", () => { const l = planFaults({ product: "x", concept: "y", object: "z", theme: { accent: "red" }, parts: [{ name: "menu" }], scenes: [{ title: "a", idea: "b", shot: "c", enter: "d", leave: "e", beats: ["it appears"], duration: 40, parts: ["field"], words: { link: "made.up" }, out: { type: "cut" } }] }, { url: "real.app", readme: "" }, film).join("|"); for (const x of ["accent", "no times", "0.6 to 12", '"field"', "made.up", '"menu" is in no scene']) expect(l).toContain(x); });
});
