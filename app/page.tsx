"use client";

import { useEffect, useRef, useState } from "react";

type Msg = {
  id: string;
  role: "user" | "assistant";
  content: string;
  thought?: string;
  elapsedMs?: number;
  error?: boolean;
};

type Health = { status: string; checkpoint?: string; device?: string; tokenizer_alignment?: string };

const SUGGESTIONS = [
  "Ndewo, kedu ka ị mere?",
  "Gbakọọ 12 + 7. Zaa naanị nọmba.",
  "Kọwaa ihe dị iche n'etiti mmiri ozuzo na mmiri osimiri.",
  "Gwa m otu ilu Igbo.",
];

const uid = () => Math.random().toString(36).slice(2);

export default function Chat() {
  const [messages, setMessages] = useState<Msg[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [thinking, setThinking] = useState(true);
  const [showThoughts, setShowThoughts] = useState(true);
  const [temperature, setTemperature] = useState(0.45);
  const [maxTokens, setMaxTokens] = useState(160);
  const [contextTurns, setContextTurns] = useState(0);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [health, setHealth] = useState<Health | null>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    fetch("/api/health")
      .then((r) => r.json())
      .then(setHealth)
      .catch(() => setHealth({ status: "offline" }));
  }, []);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages, loading]);

  async function send(text: string) {
    const message = text.trim();
    if (!message || loading) return;
    const history =
      contextTurns > 0
        ? messages
            .filter((m) => !m.error)
            .slice(-contextTurns * 2)
            .map((m) => ({ role: m.role, content: m.content }))
        : [];
    setMessages((prev) => [...prev, { id: uid(), role: "user", content: message }]);
    setInput("");
    setLoading(true);
    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message, history, thinking, temperature, max_new_tokens: maxTokens }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Request failed");
      setMessages((prev) => [
        ...prev,
        {
          id: uid(),
          role: "assistant",
          content: data.answer || "…",
          thought: data.thought || undefined,
          elapsedMs: data.elapsed_ms,
        },
      ]);
    } catch (e) {
      setMessages((prev) => [
        ...prev,
        { id: uid(), role: "assistant", content: e instanceof Error ? e.message : "Something went wrong.", error: true },
      ]);
    } finally {
      setLoading(false);
      inputRef.current?.focus();
    }
  }

  const online = health?.status === "ok";

  return (
    <div className="shell">
      <header className="topbar">
        <div className="brand">
          <div className="logo" aria-hidden>K</div>
          <div>
            <h1>Kesaya</h1>
            <p className="sub">Igbo-only AI · GENESIS-50</p>
          </div>
        </div>
        <div className="top-actions">
          <span className={`status ${online ? "on" : "off"}`} title={health?.checkpoint ?? ""}>
            <span className="dot" />
            {health === null ? "Na-ejikọ…" : online ? `Online · ${health.device}` : "Offline"}
          </span>
          <button className="icon-btn" onClick={() => setMessages([])} disabled={!messages.length || loading} title="Mkparịta ụka ọhụrụ">
            ＋ Ọhụrụ
          </button>
          <button className="icon-btn" onClick={() => setSettingsOpen((s) => !s)} aria-expanded={settingsOpen}>
            ⚙
          </button>
        </div>
      </header>

      {settingsOpen && (
        <section className="settings">
          <label className="toggle">
            <input type="checkbox" checked={thinking} onChange={(e) => setThinking(e.target.checked)} />
            <span>Echiche (thinking mode)</span>
          </label>
          <label className="toggle">
            <input type="checkbox" checked={showThoughts} onChange={(e) => setShowThoughts(e.target.checked)} />
            <span>Gosi echiche</span>
          </label>
          <label className="slider">
            <span>Temperature <b>{temperature.toFixed(2)}</b></span>
            <input type="range" min={0.05} max={1.2} step={0.05} value={temperature} onChange={(e) => setTemperature(+e.target.value)} />
          </label>
          <label className="slider">
            <span>Max tokens <b>{maxTokens}</b></span>
            <input type="range" min={20} max={400} step={10} value={maxTokens} onChange={(e) => setMaxTokens(+e.target.value)} />
          </label>
          <label className="slider">
            <span>Ncheta (history turns) <b>{contextTurns === 0 ? "Off" : contextTurns}</b></span>
            <input type="range" min={0} max={6} step={1} value={contextTurns} onChange={(e) => setContextTurns(+e.target.value)} />
          </label>
        </section>
      )}

      <main className="thread">
        {messages.length === 0 ? (
          <div className="empty">
            <div className="hero-mark" aria-hidden>K</div>
            <h2>Nnọọ! Kedu ihe ị chọrọ ịjụ?</h2>
            <p>Kesaya na-asụ naanị Igbo. Jụọ ajụjụ n&apos;Igbo.</p>
            <div className="chips">
              {SUGGESTIONS.map((s) => (
                <button key={s} className="chip" onClick={() => send(s)} disabled={loading}>
                  {s}
                </button>
              ))}
            </div>
          </div>
        ) : (
          messages.map((m) => (
            <div key={m.id} className={`row ${m.role}`}>
              <div className={`bubble ${m.role} ${m.error ? "error" : ""}`}>
                {m.role === "assistant" && m.thought && showThoughts && (
                  <details className="thought">
                    <summary>Echiche</summary>
                    <p>{m.thought}</p>
                  </details>
                )}
                <p className="text">{m.content}</p>
                {m.role === "assistant" && !m.error && (
                  <div className="meta">
                    {m.elapsedMs !== undefined && <span>{(m.elapsedMs / 1000).toFixed(1)}s</span>}
                    <button className="copy" onClick={() => navigator.clipboard?.writeText(m.content)}>
                      Detuo
                    </button>
                  </div>
                )}
              </div>
            </div>
          ))
        )}
        {loading && (
          <div className="row assistant">
            <div className="bubble assistant typing" aria-label="Kesaya na-ede">
              <span /><span /><span />
            </div>
          </div>
        )}
        <div ref={endRef} />
      </main>

      <form
        className="composer"
        onSubmit={(e) => {
          e.preventDefault();
          send(input);
        }}
      >
        <textarea
          ref={inputRef}
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              send(input);
            }
          }}
          placeholder="Dee ozi gị n'Igbo…"
          rows={1}
          maxLength={1000}
          disabled={loading}
        />
        <button type="submit" className="send" disabled={!input.trim() || loading} aria-label="Ziga">
          ➤
        </button>
      </form>
      <p className="disclaimer">
        Kesaya bụ nnwale nyocha. Azịza nwere ike ọ gaghị ezi ezi.
      </p>
    </div>
  );
}
