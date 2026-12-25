"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

type MathCritic = {
  verdict: "pass" | "fail" | "unverified" | "not_math";
  error_type?: string | null;
  expected_value?: string | null;
  kesaya_claimed_value?: string | null;
  routing_ok?: boolean | null;
  routing_error?: string | null;
  critique_igbo?: string;
  critique_en?: string;
};

type Msg = {
  id: string;
  role: "user" | "assistant";
  content: string;
  thought?: string;
  elapsedMs?: number;
  createdAt?: number;
  critic?: MathCritic;
  feedback?: "like" | "dislike" | null;
  error?: boolean;
};

type Conversation = {
  id: string;
  title: string;
  updatedAt: number;
  messages: Msg[];
};

type Health = {
  status: string;
  checkpoint?: string;
  device?: string;
  tokenizer_alignment?: string;
};

type Settings = {
  theme: "dark" | "light";
  thinking: boolean;
  temperature: number;
  topP: number;
  topK: number;
  maxTokens: number;
  contextTurns: number;
  seed: string;
  showThoughts: boolean;
  autoExpandThoughts: boolean;
  showCritic: boolean;
  showTiming: boolean;
  showTimestamps: boolean;
  fontSize: "sm" | "md" | "lg";
};

type SettingsTab = "model" | "display" | "data" | "system";

const DEFAULT_SETTINGS: Settings = {
  theme: "dark",
  thinking: true,
  temperature: 0.45,
  topP: 0.85,
  topK: 20,
  maxTokens: 160,
  contextTurns: 0,
  seed: "",
  showThoughts: true,
  autoExpandThoughts: false,
  showCritic: true,
  showTiming: true,
  showTimestamps: true,
  fontSize: "md",
};

const PRESETS = [
  { id: "focused", label: "Doro anya", temp: 0.2, topP: 0.75, topK: 10 },
  { id: "balanced", label: "Nhazi", temp: 0.45, topP: 0.85, topK: 20 },
  { id: "creative", label: "Okike", temp: 0.85, topP: 0.95, topK: 40 },
];

const CONV_KEY = "kesaya_conversations_v1";
const SETTINGS_KEY = "kesaya_settings_v1";
const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);

function makeTitle(text: string): string {
  const clean = text.trim().replace(/\s+/g, " ");
  return clean.length > 36 ? clean.slice(0, 36) + "…" : clean || "Mkparịta ụka ọhụrụ";
}

function formatTimestamp(ts?: number): string {
  if (!ts) return "";
  const d = new Date(ts);
  if (Number.isNaN(d.getTime())) return "";
  const datePart = d.toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
  const timePart = d.toLocaleTimeString(undefined, {
    hour: "numeric",
    minute: "2-digit",
  });
  return `${datePart} · ${timePart}`;
}

export default function Chat() {
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsTab, setSettingsTab] = useState<SettingsTab>("model");
  const [confirmClear, setConfirmClear] = useState(false);
  const [health, setHealth] = useState<Health | null>(null);
  const [refreshingHealth, setRefreshingHealth] = useState(false);
  const [activeDot, setActiveDot] = useState(0);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState("");

  const threadRef = useRef<HTMLDivElement>(null);
  const msgRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const hydratedRef = useRef(false);

  const fetchHealth = useCallback(() => {
    setRefreshingHealth(true);
    fetch("/api/health", { cache: "no-store" })
      .then((r) => r.json())
      .then(setHealth)
      .catch(() => setHealth({ status: "offline" }))
      .finally(() => setRefreshingHealth(false));
  }, []);

  useEffect(() => {
    try {
      const rawConv = localStorage.getItem(CONV_KEY);
      if (rawConv) {
        const parsed = JSON.parse(rawConv) as Conversation[];
        if (Array.isArray(parsed) && parsed.length > 0) {
          setConversations(parsed);
          setActiveId(parsed[0].id);
        }
      }
      const rawSet = localStorage.getItem(SETTINGS_KEY);
      if (rawSet) {
        const parsed = JSON.parse(rawSet) as Partial<Settings>;
        setSettings((prev) => ({ ...prev, ...parsed }));
      }
    } catch {
      // ignore corrupted storage
    }
    if (typeof window !== "undefined" && window.innerWidth < 760) setSidebarOpen(false);
    hydratedRef.current = true;
  }, []);

  useEffect(() => {
    if (!hydratedRef.current) return;
    try { localStorage.setItem(CONV_KEY, JSON.stringify(conversations)); } catch { /* ignore */ }
  }, [conversations]);

  useEffect(() => {
    if (!hydratedRef.current) return;
    try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings)); } catch { /* ignore */ }
  }, [settings]);

  useEffect(() => {
    fetchHealth();
  }, [fetchHealth]);

  const activeConv = useMemo(
    () => conversations.find((c) => c.id === activeId) ?? null,
    [conversations, activeId]
  );
  const messages = activeConv?.messages ?? [];
  const userTurns = useMemo(() => messages.filter((m) => m.role === "user"), [messages]);

  useEffect(() => {
    const el = threadRef.current;
    if (!el || editingId) return;
    el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
  }, [messages.length, loading, editingId]);

  const handleScroll = useCallback(() => {
    const container = threadRef.current;
    if (!container || userTurns.length === 0) return;
    const anchorY = container.getBoundingClientRect().top + container.getBoundingClientRect().height * 0.35;
    let bestIdx = 0;
    let bestDist = Infinity;
    userTurns.forEach((turn, i) => {
      const node = msgRefs.current[turn.id];
      if (!node) return;
      const dist = Math.abs(node.getBoundingClientRect().top - anchorY);
      if (dist < bestDist) {
        bestDist = dist;
        bestIdx = i;
      }
    });
    setActiveDot(bestIdx);
  }, [userTurns]);

  useEffect(() => {
    setActiveDot(Math.max(0, userTurns.length - 1));
  }, [userTurns.length, activeId]);

  function updateSetting<K extends keyof Settings>(key: K, value: Settings[K]) {
    setSettings((prev) => ({ ...prev, [key]: value }));
  }

  function toggleTheme() {
    updateSetting("theme", settings.theme === "dark" ? "light" : "dark");
  }

  async function copyMessage(id: string, text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId((curr) => (curr === id ? null : curr)), 1400);
    } catch {
      // ignore clipboard errors
    }
  }

  function setFeedback(msgId: string, kind: "like" | "dislike") {
    if (!activeId) return;
    setConversations((prev) =>
      prev.map((c) =>
        c.id !== activeId
          ? c
          : {
              ...c,
              messages: c.messages.map((m) =>
                m.id === msgId ? { ...m, feedback: m.feedback === kind ? null : kind } : m
              ),
            }
      )
    );
  }

  function jumpToTurn(turnId: string, idx: number) {
    const node = msgRefs.current[turnId];
    if (node) {
      node.scrollIntoView({ behavior: "smooth", block: "start" });
      setActiveDot(idx);
    }
  }

  function startNewChat() {
    setActiveId(null);
    setInput("");
    setEditingId(null);
    inputRef.current?.focus();
    if (typeof window !== "undefined" && window.innerWidth < 760) setSidebarOpen(false);
  }

  function selectChat(id: string) {
    setActiveId(id);
    setEditingId(null);
    if (typeof window !== "undefined" && window.innerWidth < 760) setSidebarOpen(false);
  }

  function deleteChat(e: React.MouseEvent, id: string) {
    e.stopPropagation();
    setConversations((prev) => {
      const next = prev.filter((c) => c.id !== id);
      if (activeId === id) setActiveId(next[0]?.id ?? null);
      return next;
    });
  }

  function exportChats() {
    const blob = new Blob([JSON.stringify({ exported_at: new Date().toISOString(), settings, conversations }, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `kesaya-chats-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  function clearAllChats() {
    setConversations([]);
    setActiveId(null);
    setConfirmClear(false);
  }

  async function requestReply(
    targetConvId: string,
    message: string,
    priorMessages: Msg[],
    replaceAssistantId?: string,
  ) {
    setLoading(true);
    const history =
      settings.contextTurns > 0
        ? priorMessages
            .filter((m) => !m.error)
            .slice(-settings.contextTurns * 2)
            .map((m) => ({ role: m.role, content: m.content }))
        : [];
    const parsedSeed =
      !replaceAssistantId && settings.seed.trim() !== "" && /^\d+$/.test(settings.seed.trim())
        ? Number(settings.seed.trim())
        : undefined;

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message,
          history,
          thinking: settings.thinking,
          temperature: settings.temperature,
          top_p: settings.topP,
          top_k: settings.topK,
          max_new_tokens: settings.maxTokens,
          ...(parsedSeed !== undefined ? { seed: parsedSeed } : {}),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Ndo, ihe agaghị nke ọma. Biko nwaa ọzọ.");
      const botMsg: Msg = {
        id: replaceAssistantId ?? uid(),
        role: "assistant",
        content: data.answer || "…",
        thought: data.thought || undefined,
        elapsedMs: data.elapsed_ms,
        createdAt: Date.now(),
        critic: data.critic || undefined,
        feedback: null,
      };
      setConversations((prev) =>
        prev.map((c) => {
          if (c.id !== targetConvId) return c;
          const nextMsgs = replaceAssistantId
            ? c.messages.map((m) => (m.id === replaceAssistantId ? botMsg : m))
            : [...c.messages, botMsg];
          return { ...c, updatedAt: Date.now(), messages: nextMsgs };
        })
      );
    } catch (e) {
      const errMsg: Msg = {
        id: replaceAssistantId ?? uid(),
        role: "assistant",
        content: e instanceof Error ? e.message : "Ndo, ihe agaghị nke ọma. Biko nwaa ọzọ.",
        createdAt: Date.now(),
        error: true,
      };
      setConversations((prev) =>
        prev.map((c) => {
          if (c.id !== targetConvId) return c;
          const nextMsgs = replaceAssistantId
            ? c.messages.map((m) => (m.id === replaceAssistantId ? errMsg : m))
            : [...c.messages, errMsg];
          return { ...c, updatedAt: Date.now(), messages: nextMsgs };
        })
      );
    } finally {
      setLoading(false);
      inputRef.current?.focus();
    }
  }

  async function send(text: string) {
    const message = text.trim();
    if (!message || loading) return;

    const targetConvId = activeId ?? uid();
    const existing = conversations.find((c) => c.id === targetConvId);
    const prior = existing?.messages ?? [];
    const userMsg: Msg = { id: uid(), role: "user", content: message, createdAt: Date.now() };

    setConversations((prev) => {
      if (prev.some((c) => c.id === targetConvId)) {
        return prev
          .map((c) =>
            c.id === targetConvId
              ? { ...c, updatedAt: Date.now(), messages: [...c.messages, userMsg] }
              : c
          )
          .sort((a, b) => b.updatedAt - a.updatedAt);
      }
      return [
        { id: targetConvId, title: makeTitle(message), updatedAt: Date.now(), messages: [userMsg] },
        ...prev,
      ];
    });
    setActiveId(targetConvId);
    setInput("");
    await requestReply(targetConvId, message, prior);
  }

  async function saveEdit(msgId: string) {
    const trimmed = editDraft.trim();
    if (!trimmed || !activeId || loading) return;
    const conv = conversations.find((c) => c.id === activeId);
    if (!conv) return;
    const idx = conv.messages.findIndex((m) => m.id === msgId);
    if (idx === -1) return;

    const prior = conv.messages.slice(0, idx);
    const updatedUser: Msg = { ...conv.messages[idx], content: trimmed, createdAt: Date.now() };
    setConversations((prev) =>
      prev.map((c) =>
        c.id === activeId
          ? {
              ...c,
              title: idx === 0 ? makeTitle(trimmed) : c.title,
              updatedAt: Date.now(),
              messages: [...prior, updatedUser],
            }
          : c
      )
    );
    setEditingId(null);
    setEditDraft("");
    await requestReply(activeId, trimmed, prior);
  }

  async function regenerate(assistantMsgId: string) {
    if (!activeId || loading) return;
    const conv = conversations.find((c) => c.id === activeId);
    if (!conv) return;
    const idx = conv.messages.findIndex((m) => m.id === assistantMsgId);
    if (idx <= 0) return;
    const prevUser = conv.messages[idx - 1];
    if (prevUser.role !== "user") return;
    const prior = conv.messages.slice(0, idx - 1);
    await requestReply(activeId, prevUser.content, prior, assistantMsgId);
  }

  const online = health?.status === "ok";

  return (
    <div className={`app-layout font-${settings.fontSize}`} data-theme={settings.theme}>
      {sidebarOpen && <div className="sidebar-backdrop" onClick={() => setSidebarOpen(false)} />}

      <aside className={`sidebar ${sidebarOpen ? "" : "closed"}`} aria-label="Chat history">
        <div className="sidebar-head">
          <button className="new-chat-btn" onClick={startNewChat}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M12 5v14M5 12h14" />
            </svg>
            <span>Mkparịta ụka ọhụrụ</span>
          </button>
        </div>

        <div className="history-label">Akụkọ mkparịta ụka</div>
        <div className="history-list">
          {conversations.length === 0 ? (
            <div className="history-empty">Enweghị mkparịta ụka ugbu a.</div>
          ) : (
            conversations.map((c) => (
              <div
                key={c.id}
                role="button"
                tabIndex={0}
                className={`history-item ${c.id === activeId ? "active" : ""}`}
                onClick={() => selectChat(c.id)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") selectChat(c.id);
                }}
              >
                <span className="history-title">{c.title}</span>
                <button
                  className="history-del"
                  aria-label="Hichapụ"
                  title="Hichapụ"
                  onClick={(e) => deleteChat(e, c.id)}
                >
                  ×
                </button>
              </div>
            ))
          )}
        </div>

        <div className="sidebar-foot">
          <button
            className="sidebar-settings-btn"
            onClick={() => {
              setSettingsOpen(true);
              setConfirmClear(false);
            }}
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="12" cy="12" r="3" />
              <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h0A1.65 1.65 0 0 0 9 3.09V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51h0a1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v0a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
            </svg>
            <span>Ntọala (Settings)</span>
          </button>

          <div className="sidebar-brand-row">
            <div className="sidebar-brand">
              <img src="/kesaya-logo.svg" alt="" width={16} height={16} style={{ borderRadius: 4 }} />
              <span>Kesaya · GENESIS-50</span>
            </div>
            <button
              className="theme-mini-btn"
              onClick={toggleTheme}
              title={settings.theme === "dark" ? "Ìhè (Light mode)" : "Ọchịchịrị (Dark mode)"}
              aria-label="Toggle theme"
            >
              {settings.theme === "dark" ? (
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <circle cx="12" cy="12" r="4" />
                  <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41" />
                </svg>
              ) : (
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
                </svg>
              )}
            </button>
          </div>
        </div>
      </aside>

      <div className="main">
        <header className="topbar">
          <div className="top-left">
            <button
              className="icon-btn"
              onClick={() => setSidebarOpen((o) => !o)}
              aria-label="Toggle sidebar"
              title="Akụkọ mkparịta ụka"
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                <rect x="3" y="3" width="18" height="18" rx="3" />
                <path d="M9 3v18" />
              </svg>
            </button>
            <img src="/kesaya-logo.svg" alt="Kesaya" width={24} height={24} className="brand-mark" />
            <span className="model-title">Kesaya</span>
            <span className="model-tag">Igbo AI</span>
          </div>
          <div className="top-right">
            <span className={`status-pill ${online ? "on" : ""}`} title={health?.checkpoint ?? ""}>
              <span className="status-dot" />
              <span className="status-text">
                {health === null ? "Na-ejikọ…" : online ? `${health.device}` : "Offline"}
              </span>
            </span>
          </div>
        </header>

        <div className="thread-wrap">
          <main className="thread" ref={threadRef} onScroll={handleScroll}>
            {messages.length === 0 ? (
              <div className="empty">
                <img src="/kesaya-logo.svg" alt="Kesaya" width={54} height={54} className="empty-logo" />
                <h2>Kedu ihe m ga-enyere gị aka taa?</h2>
                <p>Jụọ Kesaya ajụjụ n&apos;Igbo.</p>
              </div>
            ) : (
              <div className="thread-inner">
                {messages.map((m) => (
                  <div
                    key={m.id}
                    ref={(el) => { msgRefs.current[m.id] = el; }}
                    className={`msg-row ${m.role}`}
                  >
                    {m.role === "user" ? (
                      editingId === m.id ? (
                        <div className="edit-box">
                          <textarea
                            value={editDraft}
                            onChange={(e) => setEditDraft(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === "Enter" && !e.shiftKey) {
                                e.preventDefault();
                                saveEdit(m.id);
                              } else if (e.key === "Escape") {
                                setEditingId(null);
                              }
                            }}
                            autoFocus
                          />
                          <div className="edit-actions">
                            <button className="btn-secondary" onClick={() => setEditingId(null)}>Kagbuo</button>
                            <button className="btn-secondary" style={{ borderColor: "var(--accent)", color: "var(--accent)" }} onClick={() => saveEdit(m.id)} disabled={!editDraft.trim() || loading}>
                              Chekwaa &amp; Ziga
                            </button>
                          </div>
                        </div>
                      ) : (
                        <>
                          <div className="user-bubble">{m.content}</div>
                          <div className="user-meta-row">
                            {settings.showTimestamps && m.createdAt && (
                              <span className="msg-time">{formatTimestamp(m.createdAt)}</span>
                            )}
                            <div className="user-actions">
                            <button
                              className={`action-btn ${copiedId === m.id ? "copied" : ""}`}
                              onClick={() => copyMessage(m.id, m.content)}
                              title="Detuo (Copy)"
                              aria-label="Copy message"
                            >
                              {copiedId === m.id ? (
                                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><polyline points="20 6 9 17 4 12" /></svg>
                              ) : (
                                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"><rect x="9" y="9" width="13" height="13" rx="2" /><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" /></svg>
                              )}
                            </button>
                            <button
                              className="action-btn"
                              onClick={() => {
                                setEditingId(m.id);
                                setEditDraft(m.content);
                              }}
                              disabled={loading}
                              title="Dezie (Edit)"
                              aria-label="Edit message"
                            >
                              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"><path d="M12 20h9" /><path d="M16.5 3.5a2.12 2.12 0 1 1 3 3L7 19l-4 1 1-4Z" /></svg>
                            </button>
                          </div>
                          </div>
                        </>
                      )
                    ) : (
                      <div className="assistant-block">
                        <img src="/kesaya-logo.svg" alt="Kesaya" width={28} height={28} className="avatar-img" />
                        <div className="assistant-body">
                          {m.thought && settings.showThoughts && (
                            <details className="thought" open={settings.autoExpandThoughts}>
                              <summary>Echiche</summary>
                              <p>{m.thought}</p>
                            </details>
                          )}
                          <p className={`assistant-text ${m.error ? "error" : ""}`}>{m.content}</p>
                          {settings.showCritic && m.critic && (m.critic.verdict === "pass" || m.critic.verdict === "fail") && (
                            <div className={`critic-badge ${m.critic.verdict}`} title={m.critic.critique_en || ""}>
                              <strong>{m.critic.verdict === "pass" ? "✓ Nkwenye mgbakọ" : "⚠ Nrụrịta mgbakọ"}:</strong>{" "}
                              {m.critic.critique_igbo || m.critic.critique_en}
                              {m.critic.routing_error && <span> · ({m.critic.routing_error})</span>}
                            </div>
                          )}
                          <div className="action-bar">
                            {settings.showTiming && !m.error && m.elapsedMs !== undefined && (
                              <span className="action-time">{(m.elapsedMs / 1000).toFixed(1)}s</span>
                            )}
                            {settings.showTimestamps && m.createdAt && (
                              <span className="msg-time">{formatTimestamp(m.createdAt)}</span>
                            )}
                            <button
                              className={`action-btn ${copiedId === m.id ? "copied" : ""}`}
                              onClick={() => copyMessage(m.id, m.content)}
                              title="Detuo (Copy)"
                              aria-label="Copy response"
                            >
                              {copiedId === m.id ? (
                                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><polyline points="20 6 9 17 4 12" /></svg>
                              ) : (
                                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"><rect x="9" y="9" width="13" height="13" rx="2" /><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" /></svg>
                              )}
                            </button>
                            <button
                              className="action-btn"
                              onClick={() => regenerate(m.id)}
                              disabled={loading}
                              title="Megharịa (Regenerate)"
                              aria-label="Regenerate response"
                            >
                              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"><path d="M3 12a9 9 0 1 0 3-6.7L3 8" /><path d="M3 3v5h5" /></svg>
                            </button>
                            {!m.error && (
                              <>
                                <button
                                  className={`action-btn ${m.feedback === "like" ? "active-like" : ""}`}
                                  onClick={() => setFeedback(m.id, "like")}
                                  title="Ọ dị mma (Like)"
                                  aria-label="Like response"
                                  aria-pressed={m.feedback === "like"}
                                >
                                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"><path d="M7 10v12" /><path d="M15 5.88 14 10h5.83a2 2 0 0 1 1.92 2.56l-2.33 8A2 2 0 0 1 17.5 22H4a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2h2.76a2 2 0 0 0 1.79-1.11L12 2a3.13 3.13 0 0 1 3 3.88Z" /></svg>
                                </button>
                                <button
                                  className={`action-btn ${m.feedback === "dislike" ? "active-dislike" : ""}`}
                                  onClick={() => setFeedback(m.id, "dislike")}
                                  title="Ọ dịghị mma (Dislike)"
                                  aria-label="Dislike response"
                                  aria-pressed={m.feedback === "dislike"}
                                >
                                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"><path d="M17 14V2" /><path d="M9 18.12 10 14H4.17a2 2 0 0 1-1.92-2.56l2.33-8A2 2 0 0 1 6.5 2H20a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-2.76a2 2 0 0 0-1.79 1.11L12 22a3.13 3.13 0 0 1-3-3.88Z" /></svg>
                                </button>
                              </>
                            )}
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                ))}
                {loading && (
                  <div className="msg-row assistant">
                    <div className="assistant-block">
                      <img src="/kesaya-logo.svg" alt="Kesaya" width={28} height={28} className="avatar-img" />
                      <div className="typing" aria-label="Kesaya na-ede">
                        <span /><span /><span />
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}
          </main>

          {userTurns.length > 1 && (
            <nav className="progress-dots" aria-label="Conversation progress">
              {userTurns.map((t, i) => (
                <button
                  key={t.id}
                  className={`progress-dot ${i === activeDot ? "active" : ""}`}
                  onClick={() => jumpToTurn(t.id, i)}
                  title={makeTitle(t.content)}
                  aria-label={`Jump to turn ${i + 1}`}
                />
              ))}
            </nav>
          )}
        </div>

        <div className="composer-wrap">
          <form
            className="composer"
            onSubmit={(e) => {
              e.preventDefault();
              send(input);
            }}
          >
            <textarea
              id="chat-input"
              name="message"
              ref={inputRef}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  send(input);
                }
              }}
              placeholder="Jụọ Kesaya…"
              rows={1}
              maxLength={1000}
            />
            <button type="submit" className="send-btn" disabled={!input.trim() || loading} aria-label="Ziga">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
                <path d="M12 19V5M5 12l7-7 7 7" />
              </svg>
            </button>
          </form>
          <p className="disclaimer">Kesaya bụ nnwale nyocha. Azịza nwere ike ọ gaghị ezi ezi.</p>
        </div>
      </div>

      {settingsOpen && (
        <div className="modal-backdrop" onClick={() => setSettingsOpen(false)}>
          <div className="modal" role="dialog" aria-modal="true" aria-label="Settings" onClick={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <h3>Ntọala (Settings)</h3>
              <button className="modal-close" aria-label="Close" onClick={() => setSettingsOpen(false)}>×</button>
            </div>
            <div className="modal-body">
              <nav className="modal-nav">
                <button className={`modal-tab ${settingsTab === "model" ? "active" : ""}`} onClick={() => setSettingsTab("model")}>
                  Model & Generation
                </button>
                <button className={`modal-tab ${settingsTab === "display" ? "active" : ""}`} onClick={() => setSettingsTab("display")}>
                  Display & Theme
                </button>
                <button className={`modal-tab ${settingsTab === "data" ? "active" : ""}`} onClick={() => setSettingsTab("data")}>
                  Data & History
                </button>
                <button className={`modal-tab ${settingsTab === "system" ? "active" : ""}`} onClick={() => setSettingsTab("system")}>
                  System
                </button>
              </nav>

              <div className="modal-panel">
                {settingsTab === "model" && (
                  <>
                    <div className="setting-row" style={{ flexDirection: "column", alignItems: "flex-start" }}>
                      <div className="setting-info">
                        <strong>Sampling presets</strong>
                        <span>Quickly switch between focused, balanced, and creative replies.</span>
                      </div>
                      <div className="preset-row">
                        {PRESETS.map((p) => {
                          const active =
                            settings.temperature === p.temp &&
                            settings.topP === p.topP &&
                            settings.topK === p.topK;
                          return (
                            <button
                              key={p.id}
                              className={`preset-btn ${active ? "active" : ""}`}
                              onClick={() =>
                                setSettings((prev) => ({ ...prev, temperature: p.temp, topP: p.topP, topK: p.topK }))
                              }
                            >
                              {p.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="setting-row">
                      <div className="setting-info">
                        <strong>Echiche (thinking mode)</strong>
                        <span>Generate reasoning trace before the Igbo reply.</span>
                      </div>
                      <input type="checkbox" checked={settings.thinking} onChange={(e) => updateSetting("thinking", e.target.checked)} />
                    </div>

                    <div className="slider">
                      <div className="slider-head"><span>Temperature</span><b>{settings.temperature.toFixed(2)}</b></div>
                      <input type="range" min={0.05} max={1.5} step={0.05} value={settings.temperature} onChange={(e) => updateSetting("temperature", +e.target.value)} />
                    </div>

                    <div className="slider">
                      <div className="slider-head"><span>Top-p (nucleus sampling)</span><b>{settings.topP.toFixed(2)}</b></div>
                      <input type="range" min={0.1} max={1.0} step={0.05} value={settings.topP} onChange={(e) => updateSetting("topP", +e.target.value)} />
                    </div>

                    <div className="slider">
                      <div className="slider-head"><span>Top-k</span><b>{settings.topK}</b></div>
                      <input type="range" min={1} max={100} step={1} value={settings.topK} onChange={(e) => updateSetting("topK", +e.target.value)} />
                    </div>

                    <div className="slider">
                      <div className="slider-head"><span>Max tokens</span><b>{settings.maxTokens}</b></div>
                      <input type="range" min={20} max={400} step={10} value={settings.maxTokens} onChange={(e) => updateSetting("maxTokens", +e.target.value)} />
                    </div>

                    <div className="slider">
                      <div className="slider-head"><span>Ncheta (history turns)</span><b>{settings.contextTurns === 0 ? "Off" : settings.contextTurns}</b></div>
                      <input type="range" min={0} max={10} step={1} value={settings.contextTurns} onChange={(e) => updateSetting("contextTurns", +e.target.value)} />
                    </div>

                    <div className="setting-row">
                      <div className="setting-info">
                        <strong>Seed (reproducibility)</strong>
                        <span>Leave blank for random, or enter an integer for repeatable outputs.</span>
                      </div>
                      <input
                        className="num-input"
                        type="text"
                        inputMode="numeric"
                        placeholder="Random"
                        value={settings.seed}
                        onChange={(e) => updateSetting("seed", e.target.value.replace(/[^\d]/g, "").slice(0, 9))}
                      />
                    </div>
                  </>
                )}

                {settingsTab === "display" && (
                  <>
                    <div className="setting-row">
                      <div className="setting-info">
                        <strong>Theme</strong>
                        <span>Forest slate dark or warm Uli ivory light.</span>
                      </div>
                      <div className="preset-row">
                        <button className={`preset-btn ${settings.theme === "dark" ? "active" : ""}`} onClick={() => updateSetting("theme", "dark")}>
                          Ọchịchịrị (Dark)
                        </button>
                        <button className={`preset-btn ${settings.theme === "light" ? "active" : ""}`} onClick={() => updateSetting("theme", "light")}>
                          Ìhè (Light)
                        </button>
                      </div>
                    </div>

                    <div className="setting-row">
                      <div className="setting-info">
                        <strong>Gosi echiche</strong>
                        <span>Show the collapsible Echiche trace above replies.</span>
                      </div>
                      <input type="checkbox" checked={settings.showThoughts} onChange={(e) => updateSetting("showThoughts", e.target.checked)} />
                    </div>

                    <div className="setting-row">
                      <div className="setting-info">
                        <strong>Auto-expand Echiche</strong>
                        <span>Open thought traces automatically for debugging.</span>
                      </div>
                      <input type="checkbox" checked={settings.autoExpandThoughts} onChange={(e) => updateSetting("autoExpandThoughts", e.target.checked)} />
                    </div>

                    <div className="setting-row">
                      <div className="setting-info">
                        <strong>Gosi nkwenye mgbakọ (math critic)</strong>
                        <span>Show the pure critic badge without altering Kesaya&apos;s answer.</span>
                      </div>
                      <input type="checkbox" checked={settings.showCritic} onChange={(e) => updateSetting("showCritic", e.target.checked)} />
                    </div>

                    <div className="setting-row">
                      <div className="setting-info">
                        <strong>Gosi oge nzaghachi</strong>
                        <span>Show generation latency under each reply.</span>
                      </div>
                      <input type="checkbox" checked={settings.showTiming} onChange={(e) => updateSetting("showTiming", e.target.checked)} />
                    </div>

                    <div className="setting-row">
                      <div className="setting-info">
                        <strong>Gosi ụbọchị na oge (timestamps)</strong>
                        <span>Show date and time on every message.</span>
                      </div>
                      <input type="checkbox" checked={settings.showTimestamps} onChange={(e) => updateSetting("showTimestamps", e.target.checked)} />
                    </div>

                    <div className="setting-row">
                      <div className="setting-info">
                        <strong>Text size</strong>
                        <span>Adjust message font size across the conversation.</span>
                      </div>
                      <div className="preset-row">
                        {(["sm", "md", "lg"] as const).map((sz) => (
                          <button
                            key={sz}
                            className={`preset-btn ${settings.fontSize === sz ? "active" : ""}`}
                            onClick={() => updateSetting("fontSize", sz)}
                          >
                            {sz === "sm" ? "Small" : sz === "md" ? "Medium" : "Large"}
                          </button>
                        ))}
                      </div>
                    </div>
                  </>
                )}

                {settingsTab === "data" && (
                  <>
                    <div className="setting-row">
                      <div className="setting-info">
                        <strong>Export chat history</strong>
                        <span>Download all {conversations.length} saved conversation(s), feedback (👍/👎), and settings as JSON.</span>
                      </div>
                      <button className="btn-secondary" onClick={exportChats} disabled={conversations.length === 0}>
                        Export JSON
                      </button>
                    </div>

                    <div className="setting-row">
                      <div className="setting-info">
                        <strong>Reset settings</strong>
                        <span>Restore all Model &amp; Display settings to defaults.</span>
                      </div>
                      <button className="btn-secondary" onClick={() => setSettings(DEFAULT_SETTINGS)}>
                        Reset defaults
                      </button>
                    </div>

                    <div className="setting-row">
                      <div className="setting-info">
                        <strong>Clear all chat history</strong>
                        <span>Permanently delete all local conversations in this browser.</span>
                      </div>
                      {confirmClear ? (
                        <div className="preset-row">
                          <button className="btn-danger" onClick={clearAllChats}>Confirm delete</button>
                          <button className="btn-secondary" onClick={() => setConfirmClear(false)}>Cancel</button>
                        </div>
                      ) : (
                        <button className="btn-danger" onClick={() => setConfirmClear(true)} disabled={conversations.length === 0}>
                          Delete all
                        </button>
                      )}
                    </div>
                  </>
                )}

                {settingsTab === "system" && (
                  <>
                    <div className="kv-table">
                      <div className="kv-row"><span>Status</span><code>{health?.status ?? "checking"}</code></div>
                      <div className="kv-row"><span>Device</span><code>{health?.device ?? "—"}</code></div>
                      <div className="kv-row"><span>Checkpoint</span><code>{health?.checkpoint ?? "—"}</code></div>
                      <div className="kv-row"><span>Tokenizer alignment</span><code>{health?.tokenizer_alignment ?? "—"}</code></div>
                      <div className="kv-row"><span>Saved chats</span><code>{conversations.length}</code></div>
                    </div>
                    <div className="setting-row">
                      <div className="setting-info">
                        <strong>Refresh backend status</strong>
                        <span>Re-check /api/health without reloading the page.</span>
                      </div>
                      <button className="btn-secondary" onClick={fetchHealth} disabled={refreshingHealth}>
                        {refreshingHealth ? "Checking…" : "Refresh"}
                      </button>
                    </div>
                  </>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
