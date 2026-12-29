import { expect, test } from "bun:test";
import { keyOf, thumbPath } from "../server/thumbs.ts";

const film = (p: any = {}, s: any = {}): any => ({ id: "f1", format: "16:9", theme: { accent: "#fff" }, assets: [], scenes: [{ id: "a", type: "own", tone: "dark", duration: 3, props: { html: "<b>Hi</b>", made: 3 }, ...s }], ...p });
test("stretching a scene keeps its pictures", () => expect(keyOf(film({}, { duration: 6 }), "a", 2)).toBe(keyOf(film(), "a", 2)));
test("changing what a scene shows makes new ones", () => {
  const was = keyOf(film(), "a", 2);
  expect(keyOf(film({}, { props: { html: "<b>Ho</b>", made: 3 } }), "a", 2)).not.toBe(was);
  expect(keyOf(film({ theme: { accent: "#000" } }), "a", 2)).not.toBe(was);
  expect(keyOf(film({ format: "1:1" }), "a", 2)).not.toBe(was);
  expect(keyOf(film(), "a", 3)).not.toBe(was);
});
test("only a picture's own name opens a picture", () => { for (const x of ["../film.json", "..%2Fa.jpg", "a/b.jpg", "", "a.jpg.exe"]) expect(thumbPath(x)).toBeNull(); });
