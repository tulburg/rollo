import { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { fontsReady } from "../engine/fonts.ts";
import { Editor, Toast } from "./Editor.tsx";
import { Home } from "./Home.tsx";
import { Sheets } from "./Sheets.tsx";
import { fail, open, use } from "./store.ts";
import { Tips } from "./ui.tsx";
import "./style.css";

if ("__TAURI_INTERNALS__" in window) document.documentElement.classList.add("tauri");
addEventListener("hashchange", () => { const id = location.hash.slice(1); if (id) void open(id).catch(fail); });
function App() { const screen = use((s) => s.screen), film = use((s) => s.film), [ready, set] = useState(false); useEffect(() => { void Promise.race([fontsReady(), new Promise((r) => setTimeout(r, 2500))]).then(async () => { const id = location.hash.slice(1); if (id) await open(id).catch(() => history.replaceState(null, "", " ")); set(true); }); }, []); if (!ready) return null; return <>{screen === "edit" && film ? <><Editor /><Sheets /></> : <Home />}<Toast /><Tips /></>; }
const at = document.getElementById("root") as HTMLElement & { root?: ReturnType<typeof createRoot> };
(at.root ??= createRoot(at)).render(<App />);
