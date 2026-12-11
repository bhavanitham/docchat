"use client";
import { useEffect, useRef, useState } from "react";

type Doc = { id: number; name: string; version: number; pages: number };
type Source = { n: number; document: string; page: number; kind: string; snippet: string };
type Msg = { role: "user" | "assistant"; content: string; sources?: Source[]; found?: boolean; error?: boolean };
type Active = { msg: number; n: number } | null;

async function api(path: string, init?: RequestInit) {
  const r = await fetch(`/api${path}`, { credentials: "same-origin", ...init });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(data.error ?? "Something went wrong.");
  return data;
}

export default function Page() {
  const [user, setUser] = useState<string | null | undefined>(undefined);
  useEffect(() => { api("/auth/me").then((d) => setUser(d.email)).catch(() => setUser(null)); }, []);
  if (user === undefined) return null;
  return user ? <Workspace email={user} onLogout={() => setUser(null)} /> : <Auth onDone={setUser} />;
}

function Marker({ n, active, onClick }: { n: number; active?: boolean; onClick: () => void }) {
  return (
    <button onClick={onClick} aria-label={`Show source ${n}`} aria-pressed={!!active}
      className={`mx-0.5 px-1.5 rounded-sm bg-mark text-ink font-sans text-xs font-semibold align-super leading-none py-0.5 ${active ? "ring-2 ring-ink" : "hover:brightness-95"}`}>{n}</button>
  );
}

function Auth({ onDone }: { onDone: (e: string) => void }) {
  const [mode, setMode] = useState<"login" | "register">("login");
  const [err, setErr] = useState(""); const [busy, setBusy] = useState(false);
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault(); setErr(""); setBusy(true);
    const f = new FormData(e.currentTarget);
    try {
      const d = await api(`/auth/${mode}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email: f.get("email"), password: f.get("password") }) });
      onDone(d.email);
    } catch (x: any) { setErr(x.message); } finally { setBusy(false); }
  }
  const field = "w-full border border-rule bg-white px-3 py-2.5 rounded-md";
  return (
    <main className="min-h-screen grid lg:grid-cols-2 items-center gap-12 px-6 py-12 lg:px-20 max-w-6xl mx-auto">
      <section>
        <h1 className="font-serif text-4xl lg:text-5xl leading-[1.1] tracking-tight">Ask your documents. See exactly where each answer came from.</h1>
        <figure className="mt-10 bg-sheet border border-rule rounded-md p-5 max-w-md">
          <figcaption className="text-xs text-slate2 mb-3">Example answer</figcaption>
          <p className="font-serif text-lg leading-relaxed">Refunds are available within 30 days of purchase for unused items.<Marker n={1} onClick={() => {}} /></p>
          <p className="mt-3 border-l-4 border-mark pl-3 text-sm text-slate2">1. Refund policy.pdf, page 4</p>
        </figure>
      </section>
      <form onSubmit={submit} className="w-full max-w-sm space-y-3 lg:justify-self-end">
        <h2 className="font-serif text-2xl">{mode === "login" ? "Sign in" : "Create your account"}</h2>
        <p className="text-sm text-slate2">Your files are private to your account and are permanently removed when you delete them.</p>
        <input name="email" type="email" required placeholder="Email" autoComplete="email" aria-label="Email" className={field} />
        <input name="password" type="password" required minLength={8} placeholder="Password (8+ characters)" aria-label="Password" autoComplete={mode === "login" ? "current-password" : "new-password"} className={field} />
        {err && <p role="alert" className="text-sm text-red-700">{err}</p>}
        <button disabled={busy} className="w-full bg-ink text-white py-2.5 rounded-md disabled:opacity-60">{mode === "login" ? "Sign in" : "Create account"}</button>
        <button type="button" onClick={() => { setMode(mode === "login" ? "register" : "login"); setErr(""); }} className="text-sm text-link underline">
          {mode === "login" ? "New here? Create an account" : "Have an account? Sign in"}
        </button>
      </form>
    </main>
  );
}

function Excerpt({ s }: { s: Source }) {
  if (s.kind === "table") {
    const rows = s.snippet.split("\n").filter((l) => l.startsWith("|") && !/^\|[\s|:-]+\|$/.test(l))
      .map((l) => l.replace(/^\||\|$/g, "").split("|").map((c) => c.trim()));
    return (
      <div className="mt-4 overflow-x-auto border border-rule bg-white rounded-md">
        <table className="w-full text-sm">
          <thead><tr>{rows[0]?.map((c, i) => <th key={i} className="text-left font-semibold px-3 py-2 border-b border-rule bg-paper">{c}</th>)}</tr></thead>
          <tbody>{rows.slice(1).map((r, i) => <tr key={i} className="border-b border-rule last:border-0">{r.map((c, j) => <td key={j} className="px-3 py-2">{c}</td>)}</tr>)}</tbody>
        </table>
      </div>
    );
  }
  return <blockquote className="mt-4 bg-mark/30 border-l-4 border-mark pl-4 pr-3 py-3 font-serif leading-relaxed whitespace-pre-wrap">{s.snippet}</blockquote>;
}

function Workspace({ email, onLogout }: { email: string; onLogout: () => void }) {
  const [docs, setDocs] = useState<Doc[]>([]);
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [active, setActive] = useState<Active>(null);
  const [q, setQ] = useState(""); const [busy, setBusy] = useState(false);
  const [note, setNote] = useState(""); const [uploading, setUploading] = useState(false);
  const [drag, setDrag] = useState(false);
  const end = useRef<HTMLDivElement>(null);
  const load = () => api("/documents").then(setDocs).catch(() => {});
  useEffect(() => { load(); }, []);
  useEffect(() => { end.current?.scrollIntoView({ block: "end" }); }, [msgs, busy]);

  async function uploadFile(file: File) {
    setUploading(true); setNote(`Reading ${file.name}. Large files can take a minute.`);
    const fd = new FormData(); fd.append("file", file);
    try {
      const d = await api("/documents", { method: "POST", body: fd });
      setNote(d.replaced ? `${d.name} replaced by version ${d.version}. The old version is gone.` : `${d.name} is ready.`); load();
    } catch (x: any) { setNote(x.message); } finally { setUploading(false); }
  }
  async function remove(d: Doc) {
    if (!confirm(`Delete ${d.name}? This permanently removes its text and search data.`)) return;
    await api(`/documents/${d.id}`, { method: "DELETE" }); setNote(`${d.name} deleted.`); load();
  }
  async function send(e: React.FormEvent) {
    e.preventDefault(); const question = q.trim(); if (!question || busy) return;
    const history = msgs.filter((m) => !m.error).slice(-6).map((m) => ({ role: m.role, content: m.content }));
    const answerIndex = msgs.length + 1;
    setMsgs((m) => [...m, { role: "user", content: question }]); setQ(""); setBusy(true);
    try {
      const d = await api("/chat", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ question, history }) });
      setMsgs((m) => [...m, { role: "assistant", content: d.answer, sources: d.sources, found: d.found }]);
      setActive(d.sources?.length ? { msg: answerIndex, n: d.sources[0].n } : null);
    } catch (x: any) { setMsgs((m) => [...m, { role: "assistant", content: x.message, error: true }]); setActive(null); } finally { setBusy(false); }
  }
  async function logout() { await api("/auth/logout", { method: "POST" }); onLogout(); }
  const src = active ? msgs[active.msg]?.sources?.find((s) => s.n === active.n) : undefined;

  return (
    <div className="h-screen flex flex-col md:grid md:grid-cols-[272px_minmax(0,1fr)] lg:grid-cols-[272px_minmax(0,1fr)_380px]">
      <aside className="bg-sheet border-b md:border-b-0 md:border-r border-rule p-4 flex flex-col gap-4 overflow-y-auto max-md:max-h-56">
        <div className="flex justify-between items-baseline gap-2">
          <span className="text-sm text-slate2 truncate" title={email}>{email}</span>
          <button onClick={logout} className="text-sm text-link underline shrink-0">Sign out</button>
        </div>
        <label onDragOver={(e) => { e.preventDefault(); setDrag(true); }} onDragLeave={() => setDrag(false)}
          onDrop={(e) => { e.preventDefault(); setDrag(false); const f = e.dataTransfer.files[0]; if (f) uploadFile(f); }}
          className={`block text-center border border-dashed rounded-md py-4 text-sm cursor-pointer ${drag ? "border-ink bg-mark/30" : "border-slate2 hover:bg-paper"} ${uploading ? "opacity-50 pointer-events-none" : ""}`}>
          Upload a document
          <span className="block text-xs text-slate2 mt-0.5">PDF, .txt or .md. Drop a file or click.</span>
          <input type="file" accept=".pdf,.txt,.md" className="sr-only" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) uploadFile(f); }} />
        </label>
        {note && <p role="status" className="text-sm text-slate2">{note}</p>}
        <ul>
          {docs.map((d) => (
            <li key={d.id} className="py-2.5 border-b border-rule text-sm">
              <div className="flex justify-between gap-2"><span className="font-medium break-all">{d.name}</span>
                <button onClick={() => remove(d)} className="text-red-700 underline shrink-0">Delete</button></div>
              <div className="text-slate2">Version {d.version}, {d.pages} {d.pages === 1 ? "page" : "pages"}</div>
            </li>
          ))}
          {!docs.length && <li className="text-sm text-slate2">No documents yet. Upload one to start asking questions.</li>}
        </ul>
      </aside>

      <main className="flex flex-col min-h-0 min-w-0">
        <div className="flex-1 overflow-y-auto px-5 md:px-10 py-8">
          <div className="max-w-[40rem] mx-auto space-y-8">
            {!msgs.length && <p className="font-serif text-2xl text-slate2 leading-snug">Ask a question about your documents. Each answer lists the page it came from. If the answer isn’t in your files, you’ll be told.</p>}
            {msgs.map((m, i) => <Bubble key={i} m={m} index={i} active={active} setActive={setActive} />)}
            {busy && <p className="text-sm text-slate2 pulse-line" role="status">Searching your documents…</p>}
            <div ref={end} />
          </div>
        </div>
        <form onSubmit={send} className="border-t border-rule bg-sheet px-5 md:px-10 py-4">
          <div className="max-w-[40rem] mx-auto flex gap-2">
            <input value={q} onChange={(e) => setQ(e.target.value)} maxLength={1000} aria-label="Question" disabled={!docs.length}
              placeholder={docs.length ? "Ask about your documents" : "Upload a document first"} className="flex-1 border border-rule bg-white px-3 py-2.5 rounded-md" />
            <button disabled={busy || !docs.length || !q.trim()} className="bg-ink text-white px-5 rounded-md disabled:opacity-40">Ask</button>
          </div>
        </form>
      </main>

      <aside className="hidden lg:block bg-sheet border-l border-rule p-6 overflow-y-auto" aria-label="Source passage">
        {src ? (
          <>
            <p className="text-sm text-slate2">Source {src.n}</p>
            <h2 className="font-serif text-xl mt-1 break-words">{src.document}</h2>
            <p className="text-sm mt-1">Page {src.page}{src.kind === "table" ? ", table" : ""}</p>
            <Excerpt s={src} />
            {src.snippet.length >= 3000 && <p className="text-xs text-slate2 mt-2">Excerpt shortened.</p>}
          </>
        ) : <p className="font-serif text-lg text-slate2 leading-snug">Select a numbered marker in an answer to see the exact passage it came from.</p>}
      </aside>
    </div>
  );
}

function Bubble({ m, index, active, setActive }: { m: Msg; index: number; active: Active; setActive: (a: Active) => void }) {
  if (m.role === "user") return <p className="ml-auto w-fit max-w-[85%] bg-ink text-white rounded-md px-4 py-2.5">{m.content}</p>;
  const toggle = (n: number) => setActive(active?.msg === index && active.n === n ? null : { msg: index, n });
  const isActive = (n: number) => active?.msg === index && active.n === n;
  if (m.error) return (
    <div className="border-l-4 border-red-700 pl-4">
      <p className="font-medium">Couldn’t get an answer</p>
      <p className="text-slate2 mt-1">{m.content}</p>
    </div>
  );
  if (m.found === false) return (
    <div className="border-l-4 border-slate2 pl-4">
      <p className="font-medium">Not found in your documents</p>
      <p className="text-slate2 mt-1">{m.content}</p>
    </div>
  );
  const open = m.sources?.find((s) => isActive(s.n));
  return (
    <div>
      <p className="font-serif text-[1.2rem] leading-[1.7] whitespace-pre-wrap">
        {m.content.split(/(\[\d+\])/g).map((p, i) => {
          const n = /^\[(\d+)\]$/.exec(p)?.[1];
          return n && m.sources?.some((s) => s.n === +n) ? <Marker key={i} n={+n} active={isActive(+n)} onClick={() => toggle(+n)} /> : <span key={i}>{p}</span>;
        })}
      </p>
      {!!m.sources?.length && (
        <ul className="mt-4 space-y-1.5 text-sm">
          {m.sources.map((s) => (
            <li key={s.n} className={`border-l-4 pl-3 ${isActive(s.n) ? "border-ink" : "border-mark"}`}>
              <button onClick={() => toggle(s.n)} className="text-left hover:underline">
                {s.n}. {s.document}, page {s.page}{s.kind === "table" ? " (table)" : ""}
              </button>
            </li>
          ))}
        </ul>
      )}
      {open && <div className="lg:hidden"><Excerpt s={open} /></div>}
    </div>
  );
}
