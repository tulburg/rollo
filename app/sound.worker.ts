import "./shim.ts";
const engine = import("../engine/sound.ts");
self.onmessage = async (e: MessageEvent) => { const { renderSound } = await engine; const { id, film, file } = e.data, { L, R } = renderSound(film, file), n = Math.max(1600, Math.round((L.length / 44100) * 60)), peaks = new Float32Array(n), k = L.length / n; for (let i = 0; i < n; i++) { let m = 0; for (let j = Math.floor(i * k); j < (i + 1) * k; j += 5) m = Math.max(m, Math.abs(L[j] ?? 0)); peaks[i] = m; } (self as any).postMessage({ id, L, R, peaks }, [L.buffer, R.buffer, peaks.buffer]); };
