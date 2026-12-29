import { ArrowUp, FileText, Film as Clip, ImagePlus, Loader2, Music, Plus, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { attach, detach, fail, get, send, set, use, type Item } from "./store.ts";
import { Button } from "./ui.tsx";

const PIC = { image: null, video: <Clip size={14} />, audio: <Music size={14} />, text: <FileText size={14} /> };
const Chip = ({ x }: { x: Item }) => <li className="chip" title={x.name}>{x.url ? <img src={x.url} alt="" /> : PIC[x.kind]}<span>{x.name}</span><button type="button" aria-label={`Remove ${x.name}`} onClick={() => detach(x.key)}><X size={12} /></button></li>;
/** The one way to ask for something: what to change, and anything Claude should have with it. */
export function Message({ scene }: { scene?: string }) {
  const { text, files } = use((s) => s.draft), asking = use((s) => s.asking), [sec, setSec] = useState(0), [over, setOver] = useState(false), pick = useRef<HTMLInputElement>(null), depth = useRef(0);
  useEffect(() => { if (!asking) return; const f = () => setSec(Math.floor((Date.now() - asking.since) / 1000)); f(); const t = setInterval(f, 1000); return () => clearInterval(t); }, [asking?.since]);
  const put = (l: Iterable<File>) => { try { attach(l); } catch (e) { fail(e); } }, ready = !!text.trim() && !asking;
  const has = (e: React.DragEvent) => [...e.dataTransfer.types].includes("Files");
  return <form className={`msg ${over ? "over" : ""}`} onSubmit={(e) => { e.preventDefault(); if (ready) void send(scene); }}
    onDragEnter={(e) => { if (has(e)) { e.preventDefault(); depth.current++; setOver(true); } }} onDragOver={(e) => { if (has(e)) { e.preventDefault(); e.dataTransfer.dropEffect = "copy"; } }} onDragLeave={() => { if (--depth.current <= 0) { depth.current = 0; setOver(false); } }}
    onDrop={(e) => { e.preventDefault(); depth.current = 0; setOver(false); /* The window itself also takes files, for the film. */ set({ dropped: Date.now() }); put(e.dataTransfer.files); }}>
    {files.length > 0 && <ul>{files.map((x) => <Chip key={x.key} x={x} />)}</ul>}
    <textarea id="ask" rows={2} value={text} disabled={!!asking} placeholder={scene ? "Change this scene" : "Change the film, or ask Claude to watch it and improve it"} aria-label={scene ? "Ask Claude to change this scene" : "Ask Claude to change this film"} onChange={(e) => set({ draft: { ...get().draft, text: e.target.value } })}
      onPaste={(e) => { if (e.clipboardData.files.length) { e.preventDefault(); put(e.clipboardData.files); } }} onKeyDown={(e) => { if (e.key === "Escape") e.currentTarget.blur(); if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); if (ready) void send(scene); } }} />
    <div className="end">{!asking && <Button icon={<Plus size={16} />} aria-label="Add files" data-tip="Add files" onClick={() => pick.current?.click()} />}{asking ? <span className="busy" role="status"><Loader2 size={14} className="spin" />{asking.say}, {sec < 60 ? `${sec}s` : `${Math.floor(sec / 60)}m ${sec % 60}s`}</span> : <Button className="go" icon={<ArrowUp size={16} />} type="submit" aria-label="Send" disabled={!ready} />}</div>
    <input ref={pick} type="file" hidden multiple onChange={(e) => { const l = [...(e.target.files ?? [])]; e.target.value = ""; put(l); }} />
    {over && <div className="here"><ImagePlus size={16} />Drop to send with your message</div>}
  </form>;
}
