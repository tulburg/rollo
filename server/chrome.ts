/** A small Chrome driver: enough to open pages, run a function in them and take their picture. */
import { existsSync, mkdtempSync, rmSync, readdirSync } from "node:fs";
import { tmpdir, homedir } from "node:os";
import { basename, join } from "node:path";

/** The headless build that Playwright and Puppeteer download, newest first. Used when there is no browser: it draws at a little over half the speed. */
function shells(): string[] {
  const res: string[] = [], dirs = (d: string) => { try { return readdirSync(d).sort((a, b) => b.localeCompare(a, undefined, { numeric: true })).map((x) => join(d, x)); } catch { return []; } };
  for (const v of [...dirs(join(homedir(), "Library/Caches/ms-playwright")).filter((x) => /headless_shell-/.test(x)), ...dirs(join(homedir(), ".cache/puppeteer/chrome-headless-shell"))]) for (const d of dirs(v)) for (const b of ["chrome-headless-shell", "headless_shell"]) if (/mac/.test(basename(d)) && existsSync(join(d, b))) res.push(join(d, b));
  return res;
}
const BINS = [process.env.ROLLO_CHROME, "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/Applications/Chromium.app/Contents/MacOS/Chromium", "/Applications/Brave Browser.app/Contents/MacOS/Brave Browser", "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge", join(homedir(), "Applications/Google Chrome.app/Contents/MacOS/Google Chrome"), ...shells()];
export const chromePath = () => BINS.find((b) => b && existsSync(b));

export type Page = { send: (m: string, p?: any) => Promise<any>; /** Patience, in milliseconds, for work that takes long. */ eval: (js: string, patience?: number) => Promise<any>; shot: (o?: any) => Promise<Buffer>; close: () => Promise<void> };
export class Chrome {
  private born = Date.now(); private n = 0; private gone = false; private wait = new Map<number, { ok: (v: any) => void; no: (e: Error) => void }>();
  private constructor(private ws: WebSocket, private proc: Bun.Subprocess, private dir: string, private bin: string) {
    ws.onmessage = (e) => { const m = JSON.parse(String(e.data)); if (!m.id) return; const w = this.wait.get(m.id); this.wait.delete(m.id); if (m.error) w?.no(new Error(m.error.message)); else w?.ok(m.result); };
    ws.onclose = () => { this.gone = true; for (const w of this.wait.values()) w.no(new Error("Chrome closed")); this.wait.clear(); };
  }
  /** Now and then a Chrome quits while starting. That one is cleared away and another is started. */
  static async open(): Promise<Chrome> { for (let go = 1; ; go++) try { return await Chrome.start(); } catch (e) { if (go >= 4 || !chromePath()) throw e; await Bun.sleep(150 * go); } }
  private static async start(): Promise<Chrome> {
    const bin = chromePath(); if (!bin) throw new Error("Rollo needs Google Chrome to export. Install it, then export again.");
    const dir = mkdtempSync(join(tmpdir(), "rollo-chrome-"));
    const proc = Bun.spawn([bin, "--headless=new", `--user-data-dir=${dir}`, "--remote-debugging-port=0", "--no-first-run", "--no-default-browser-check", /* Nothing but the page: no updates, sync, extensions or keychain running beside a long export. */ "--disable-background-networking", "--disable-component-update", "--disable-component-extensions-with-background-pages", "--disable-extensions", "--disable-sync", "--disable-default-apps", "--disable-client-side-phishing-detection", "--metrics-recording-only", "--password-store=basic", "--use-mock-keychain", "--disable-hang-monitor", "--hide-scrollbars", "--mute-audio", /* A picture is taken when it is drawn, not when a screen would refresh. */ "--disable-frame-rate-limit", "--disable-gpu-vsync", "--force-color-profile=srgb", "--disable-background-timer-throttling", "--disable-renderer-backgrounding", "--disable-backgrounding-occluded-windows", "--disable-features=CalculateNativeWinOcclusion,Translate,OptimizationHints,MediaRouter,DialMediaRouteProvider", "--autoplay-policy=no-user-gesture-required", "about:blank"], { stdout: "ignore", stderr: "ignore" });
    const port = join(dir, "DevToolsActivePort");
    try {
      let at = ""; for (let i = 0; i < 160 && !/^\d+\n\S+/.test(at); i++) { if (proc.exitCode !== null || proc.signalCode) break; await Bun.sleep(50); at = existsSync(port) ? await Bun.file(port).text().catch(() => "") : ""; }
      const [p, path] = at.trim().split("\n"); if (!path) throw new Error("Chrome did not start"); const ws = new WebSocket(`ws://127.0.0.1:${p}${path}`);
      await new Promise((ok, no) => { ws.onopen = ok; ws.onerror = () => no(new Error("Chrome did not start")); });
      return new Chrome(ws, proc, dir, bin);
    } catch (e) { proc.kill(9); await proc.exited; rmSync(dir, { recursive: true, force: true, maxRetries: 3 }); throw e; }
  }
  /** Google Chrome stops giving pictures after 30 seconds, when its own services wake up. It is replaced before that. */
  get tired() { return !/headless[-_]shell$/.test(this.bin) && Date.now() - this.born > 22_000; }
  send(method: string, params: any = {}, sessionId?: string, patience = 20_000): Promise<any> { const id = ++this.n; return new Promise((ok, no) => { if (this.gone) return no(new Error("Chrome closed")); const late = setTimeout(() => { this.wait.delete(id); no(new Error("Chrome did not answer")); }, patience); this.wait.set(id, { ok: (v) => { clearTimeout(late); ok(v); }, no: (e) => { clearTimeout(late); no(e); } }); this.ws.send(JSON.stringify({ id, method, params, sessionId })); }); }
  async page(url: string, w: number, h: number, scale = 1): Promise<Page> {
    const { targetId } = await this.send("Target.createTarget", { url: "about:blank", newWindow: true, width: w, height: h }), { sessionId } = await this.send("Target.attachToTarget", { targetId, flatten: true });
    const send = (m: string, p?: any, patience?: number) => this.send(m, p, sessionId, patience);
    await send("Page.enable"); await send("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: scale, mobile: false }); await send("Page.navigate", { url });
    return {
      send, close: async () => { await this.send("Target.closeTarget", { targetId }).catch(() => {}); },
      eval: async (expression, patience) => { const r = await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true }, patience); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text); return r.result.value; },
      shot: async (o = {}) => Buffer.from((await send("Page.captureScreenshot", { format: "jpeg", quality: 96, optimizeForSpeed: true, ...o })).data, "base64"),
    };
  }
  async close() { try { this.ws.close(); } catch {} this.proc.kill(); await this.proc.exited; rmSync(this.dir, { recursive: true, force: true }); }
}
