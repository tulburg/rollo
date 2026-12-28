import { afterAll, beforeAll, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

// The real server, on its own port and its own data, started the way the desktop app starts it.
const dir = mkdtempSync(join(tmpdir(), "rollo-test-")), at = "http://127.0.0.1:4499"; let p: Bun.Subprocess;
beforeAll(async () => {
  for (const d of ["web/sub", "data", "projects"]) mkdirSync(join(dir, d), { recursive: true }); writeFileSync(join(dir, "web/index.html"), "<title>Rollo</title>"); writeFileSync(join(dir, "secret.txt"), "secret");
  p = Bun.spawn([process.execPath, "server/index.ts"], { cwd: join(import.meta.dir, ".."), env: { ...process.env, ROLLO_PORT: "4499", ROLLO_WEB_DIR: dir + "/web/sub/..", ROLLO_DATA_DIR: join(dir, "data"), ROLLO_PROJECTS_DIR: join(dir, "projects"), ROLLO_CLAUDE: "" }, stdout: "ignore", stderr: "ignore" });
  for (let i = 0; i < 100; i++) { if (await fetch(at + "/api/status").then(() => true, () => false)) break; await Bun.sleep(50); }
});
afterAll(() => { p.kill(); rmSync(dir, { recursive: true, force: true }); });
const post = (path: string, body: unknown, method = "POST", headers = {}) => fetch(at + "/api/" + path, { method, headers: { "content-type": "application/json", ...headers }, body: JSON.stringify(body) });

test("the app is served even when its folder is given with dots in it", async () => { expect(await (await fetch(at + "/")).text()).toContain("Rollo"); });
test("nothing outside the app's folder is served", async () => { for (const x of ["/..%2fsecret.txt", "/%2e%2e/secret.txt", "/files/..%2f..%2fsecret.txt"]) expect(await (await fetch(at + x)).text()).not.toContain("secret\n"); });
test("other websites cannot use it", async () => { expect((await post("films", {}, "POST", { origin: "https://example.com" })).status).toBeGreaterThanOrEqual(400); });
test("a film can be made, saved, read back and removed", async () => {
  const f = await (await post("films", {})).json(); expect(f.scenes).toEqual([]);
  await post("films/" + f.id, { ...f, name: "Mine" }, "PUT"); expect((await (await fetch(`${at}/api/films/${f.id}`)).json()).name).toBe("Mine");
  await fetch(`${at}/api/films/${f.id}`, { method: "DELETE" }); expect((await (await fetch(at + "/api/films")).json()).length).toBe(0);
});
test("folders outside the projects folder are refused", async () => { expect((await post("films", { path: "/etc" })).status).toBeGreaterThanOrEqual(400); });
