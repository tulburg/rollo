import { describe, expect, test } from "bun:test";
import { cleanCss, evenStroke, ownCues } from "../engine/own.tsx";
import { fieldsOf, nameOf } from "../engine/registry.ts";
import { accept, exact } from "../server/director.ts";
import { codeOf, dress, lint, parse, sections } from "../server/studio.ts";
import type { Film, Scene } from "../shared/types.ts";

const film = (o: Partial<Film> = {}): Film => ({ id: "f1", name: "Test", format: "16:9", assets: [{ id: "a1", name: "a", file: "a.png", kind: "image", w: 1600, h: 1000 }], updatedAt: 0, rev: 1, scenes: [], theme: { accent: "#3457f0", font: "inter", backdrop: "studio", grain: true }, sound: { music: "pulse", musicVolume: 0.7, effects: true, effectsVolume: 0.8 }, ...o });
const code = { html: `<h1>{{headline}}</h1><img data-pic="shot">`, css: "@keyframes in{from{opacity:0}}h1{animation:in .5s both}", words: { headline: "say it" }, pics: { shot: "a1" }, cues: [{ t: 1, kind: "click" }] };
const own = (o: any = {}): Scene => accept(film(), { scenes: [{ type: "own", duration: 4, title: "One", idea: "An idea", code, ...o }] })[0];

describe("scenes Claude designs", () => {
  test("an answer in sections is read exactly, with or without code fences", () => { const l = sections("hello\n@@html s1\n```html\n<b>@@ not a section</b>\n```\n@@css s1\n.a{}\n@@words s1\n{\"k\":\"v\"}\n"); expect(l.map((x) => x.kind + x.name)).toEqual(["htmls1", "csss1", "wordss1"]); expect(codeOf(l, "s1")).toMatchObject({ html: "<b>@@ not a section</b>", css: ".a{}", words: { k: "v" } }); expect(codeOf(l, "s2")).toBeNull(); });
  test("broken JSON falls back instead of failing", () => expect(parse("{nope", 7)).toBe(7));
  test("every word and picture in it can be edited", () => { const s = own(); expect(s.props["w:headline"]).toBe("Say it"); expect(s.props["p:shot"]).toBe("a1"); expect(fieldsOf(s).map((f) => [f.k, f.label, f.type])).toEqual([["w:headline", "Headline", "area"], ["p:shot", "Shot", "asset"]]); expect(nameOf(s)).toBe("One"); });
  test("unknown pictures are not used", () => expect(own({ code: { ...code, pics: { shot: "zz" } } }).props["p:shot"]).toBeUndefined());
  test("a scene Claude left alone comes back exactly as it was", () => { const s = own(), f = film({ scenes: [s] }); expect(accept(f, { scenes: [{ id: s.id }] })[0]).toEqual(s); });
  test("changing words keeps the design, and new code keeps the words it still uses", () => { const s = own(), f = film({ scenes: [s] }), [a] = accept(f, { scenes: [{ id: s.id, words: { headline: "Now this" } }] }); expect(a.props.html).toBe(s.props.html); expect(a.props["w:headline"]).toBe("Now this"); expect(dress(f, a.props, { html: "<p>{{headline}}</p>", css: "" }, 3)["w:headline"]).toBe("Now this"); });
  test("a scene without a design is refused", () => expect(accept(film(), { scenes: [{ type: "own", title: "x" }] })).toEqual([]));
  test("a made-up link is replaced", () => { const s = own({ code: { ...code, html: "{{link}}", words: { link: "made.up/x" } } }); expect(exact(film({ scenes: [s] }), { url: "real.app", readme: "" }).scenes[0].props["w:link"]).toBe("real.app"); });
  test("mistakes in the writing are found", () => { const f = film({ kit: { css: "", parts: { menu: "<b></b>" } } }), s = own({ code: { html: `<part name="menu"></part><part name="gone"></part><i style="animation:spin 1s linear infinite"></i>`, css: "h1{animation:in .6s cubic-bezier(.1,1,.2,1) calc(.2s + var(--i)*.05s) both}" } }), l = lint(f, s).join("|"); expect(l).toContain('"in" has no'); expect(l).toContain('"spin" has no'); expect(l).toContain('"gone"'); expect(l).not.toContain('"menu"'); expect(lint(film(), own())).toEqual([]); expect(lint(film(), own({ code: { ...code, css: code.css + "/* animation: while it moves */", html: "<!-- animation: left alone -->" + code.html } }))).toEqual([]); });
  test("sounds follow the scene when its length changes", () => { const p = { made: 4, cues: [{ t: 2, kind: "click" }, { t: 1, kind: "explode" }] }; expect(ownCues(p, 2, { dur: 2 } as any)).toEqual([{ t: 1, kind: "click", gain: 0.7, pan: 0 }]); });
});
describe("styles cannot reach the outside", () => {
  test("addresses and imports are removed, shapes and embedded pictures stay", () => { const c = cleanCss(`@import url(https://x.y/a.css);@font-face{src:url(//x.y/f)}a{background:url("https://x.y/p.png");mask:url(#m);background-image:url(data:image/png;base64,AA)}b{background:image-set("https://x.y/1" 1x)}`); expect(c).not.toContain("x.y"); expect(c).toContain("url(#m)"); expect(c).toContain("data:image/png"); });
  test("an address hidden with escapes is found too", () => expect(cleanCss("a{background:u\\72l(https://x.y)}")).not.toMatch(/\\72/));
  test("outlines become a number both engines can animate", () => { expect(evenStroke(".b{-webkit-text-stroke:4px currentColor;color:red}")).toBe(".b{--stroke:4;-webkit-text-stroke-color:currentColor;color:red}"); expect(evenStroke("to{-webkit-text-stroke-width:0px;opacity:1}")).toBe("to{--stroke:0;opacity:1}"); expect(evenStroke("a{-webkit-text-stroke:.05em red}")).toContain("-webkit-text-stroke:.05em red"); });
  test("symbols in content stay", () => expect(cleanCss('a::before{content:"\\2318"}')).toContain('"\\2318"'));
});
