/** In development the bundler adds page-only helpers to every module. The sound worker has no page, so it gets stand-ins. */
const g = globalThis as any; g.window ??= g; g.$RefreshReg$ ??= () => {}; g.$RefreshSig$ ??= () => (t: unknown) => t;
export {};
