/** An animated WebP, put together by hand. Chrome draws and packs the pictures; this only lays them one after the other. */
export type Pic = { /** Where the changed part sits, and its size. */ x: number; y: number; w: number; h: number; /** A WebP picture, or nothing when the frame looks like the one before it. */ data?: string; /** Another picture whose see-through parts are those of this one. */ mask?: string };
const u24 = (n: number) => [n & 255, (n >> 8) & 255, (n >> 16) & 255];
const chunk = (name: string, ...body: Uint8Array[]) => { const n = body.reduce((a, b) => a + b.length, 0), r = new Uint8Array(8 + n + (n & 1)); r.set(new TextEncoder().encode(name)); new DataView(r.buffer).setUint32(4, n, true); let at = 8; for (const b of body) { r.set(b, at); at += b.length; } return r; };
/** The parts of a still picture that a moving one needs. */
function parts(b64: string, only: string[]): Uint8Array[] {
  const d = new Uint8Array(Buffer.from(b64, "base64")), v = new DataView(d.buffer, d.byteOffset, d.byteLength), res: Uint8Array[] = [];
  for (let at = 12; at + 8 <= d.length; ) { const name = String.fromCharCode(...d.subarray(at, at + 4)), n = v.getUint32(at + 4, true), end = at + 8 + n + (n & 1); if (only.includes(name)) { const p = new Uint8Array(8 + n + (n & 1)); p.set(d.subarray(at, Math.min(end, d.length))); res.push(p); } at = end; }
  if (!res.length) throw new Error("A picture could not be read."); return res;
}
export function webp(W: number, H: number, fps: number, pics: Pic[]): Uint8Array[] {
  const out: Uint8Array[] = [], at = (i: number) => Math.round((i * 1000) / fps);
  for (let i = 0; i < pics.length; ) { const p = pics[i]; let j = i + 1; while (j < pics.length && !pics[j].data) j++; if (!p.data) throw new Error("The first picture is missing.");
    out.push(chunk("ANMF", new Uint8Array([...u24(p.x / 2), ...u24(p.y / 2), ...u24(p.w - 1), ...u24(p.h - 1), ...u24(at(j) - at(i)), 0]), ...(p.mask ? parts(p.mask, ["ALPH"]) : []), ...parts(p.data, ["VP8 "]))); i = j; }
  const head = [chunk("VP8X", new Uint8Array([0x12, 0, 0, 0, ...u24(W - 1), ...u24(H - 1)])), chunk("ANIM", new Uint8Array([0, 0, 0, 255, 0, 0]))], n = [...head, ...out].reduce((a, b) => a + b.length, 4), riff = new Uint8Array(12);
  riff.set(new TextEncoder().encode("RIFF")); new DataView(riff.buffer).setUint32(4, n, true); riff.set(new TextEncoder().encode("WEBP"), 8); return [riff, ...head, ...out];
}
