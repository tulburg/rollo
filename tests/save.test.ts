import { expect, test } from "bun:test";
import { mkdtempSync } from "node:fs"; import { tmpdir } from "node:os"; import { join } from "node:path";
test("many saves at the same moment all succeed, and the last one wins", async () => {
  // In a process of its own, so the real library is never touched.
  const code = `const { save, load } = await import(${JSON.stringify(join(import.meta.dir, "../server/store.ts"))}); const f = { id: "race", name: "0", scenes: [], assets: [] }; await Promise.all(Array.from({ length: 40 }, (_, i) => save({ ...f, name: String(i) }))); console.log((await load("race")).name);`;
  const p = Bun.spawn([process.execPath, "-e", code], { env: { ...process.env, ROLLO_DATA_DIR: mkdtempSync(join(tmpdir(), "rollo-save-")) }, stdout: "pipe", stderr: "pipe" }), [o, e] = await Promise.all([new Response(p.stdout).text(), new Response(p.stderr).text()]); expect(e).toBe(""); expect(o.trim()).toBe("39");
});
