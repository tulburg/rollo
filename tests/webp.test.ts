import { expect, test } from "bun:test";
import { webp } from "../server/webp.ts";
const still = (n: number) => { const b = new Uint8Array(20 + n + (n & 1)), v = new DataView(b.buffer); b.set(new TextEncoder().encode("RIFF")); v.setUint32(4, b.length - 8, true); b.set(new TextEncoder().encode("WEBPVP8 "), 8); v.setUint32(16, n, true); return Buffer.from(b).toString("base64"); };
const read = (d: Uint8Array) => { const v = new DataView(d.buffer), l: { name: string; at: number }[] = []; for (let at = 12; at < d.length; ) { const n = v.getUint32(at + 4, true); l.push({ name: String.fromCharCode(...d.subarray(at, at + 4)), at: at + 8 }); at += 8 + n + (n & 1); } return l; };
const u24 = (d: Uint8Array, at: number) => d[at] | (d[at + 1] << 8) | (d[at + 2] << 16);
const join = (l: Uint8Array[]) => new Uint8Array(Buffer.concat(l));
test("pictures that look the same become one that stays longer", () => {
  const d = join(webp(1280, 720, 24, [{ x: 0, y: 0, w: 1280, h: 720, data: still(9) }, { x: 0, y: 0, w: 1, h: 1 }, { x: 0, y: 0, w: 1, h: 1 }, { x: 32, y: 16, w: 48, h: 32, data: still(4) }])), l = read(d), f = l.filter((x) => x.name === "ANMF");
  expect(l.map((x) => x.name)).toEqual(["VP8X", "ANIM", "ANMF", "ANMF"]); expect(new DataView(d.buffer).getUint32(4, true)).toBe(d.length - 8);
  expect(u24(d, l[0].at + 4)).toBe(1279); expect(u24(d, l[0].at + 7)).toBe(719); expect(u24(d, f[0].at + 12)).toBe(125); expect(u24(d, f[1].at + 12)).toBe(42);
  expect([u24(d, f[1].at) * 2, u24(d, f[1].at + 3) * 2, u24(d, f[1].at + 6) + 1, u24(d, f[1].at + 9) + 1]).toEqual([32, 16, 48, 32]);
});
test("the whole lasts as long as the film", () => { const n = 24 * 7 + 5, d = join(webp(64, 64, 24, Array.from({ length: n }, () => ({ x: 0, y: 0, w: 64, h: 64, data: still(2) })))); expect(read(d).filter((x) => x.name === "ANMF").reduce((a, x) => a + u24(d, x.at + 12), 0)).toBe(Math.round((n / 24) * 1000)); });
