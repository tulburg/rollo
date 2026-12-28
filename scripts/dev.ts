/** Runs the server and the interface together, both reloading on change. */
const env = { ...process.env, ROLLO_DEV: "1" }, io = { stdout: "inherit", stderr: "inherit", env } as const;
const procs = [Bun.spawn([process.execPath, "--watch", "server/index.ts"], io), Bun.spawn([process.execPath, "x", "vite"], io)];
const stop = () => { for (const p of procs) p.kill(); process.exit(0); };
process.on("SIGINT", stop); process.on("SIGTERM", stop);
await Promise.race(procs.map((p) => p.exited)); stop();
export {};
