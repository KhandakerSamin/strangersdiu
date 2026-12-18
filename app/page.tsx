"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  MessagesSquare, Users, Moon, Sun, GraduationCap, VenetianMask, WifiOff,
  ShieldCheck, Menu, SendHorizontal, Reply, X, EyeOff, Dices,
  Mars, Venus, Bookmark, Ban, Flag, SkipForward, LogOut, Sparkles,
} from "lucide-react";

function LogoTile({ size = 44 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden style={{ flex: "none" }}>
      <defs>
        <linearGradient id="sdg" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#1d6a3e" />
          <stop offset="1" stopColor="#0c3520" />
        </linearGradient>
      </defs>
      <rect width="64" height="64" rx="17" fill="url(#sdg)" />
      <path d="M23 41 L23 51 L34 41 Z" fill="#f7f5ef" />
      <rect x="13" y="12" width="38" height="29" rx="10" fill="#f7f5ef" />
      <text x="32" y="35" textAnchor="middle" fontFamily="Segoe UI, system-ui, sans-serif"
        fontSize="23" fontWeight="850" fill="#14532d">S</text>
      <circle cx="49" cy="14" r="6" fill="#dcbe5c" stroke="#0c3520" strokeWidth="2.5" />
    </svg>
  );
}

type Screen = "home" | "rules" | "waiting" | "chat" | "ended";

const INFO: Record<string, { title: string; body: string[] }> = {
  help: {
    title: "Help",
    body: [
      "StrangersDIU pairs you with another DIU student for an anonymous text chat. There is no login, no name and no photo.",
      "Choose your own gender honestly. There is no partner choice — matching is random, and gender stays hidden until you have both chatted a little (10 messages in total), then it is revealed to both of you.",
      "Tap Next to leave and meet someone new. Tap the menu to save the chat, add a friend, block, or report.",
      "If your network drops, do not close the page. Your chat stays alive and reconnects by itself — you will see a “Network issue” note while it waits.",
    ],
  },
  safety: {
    title: "Safety",
    body: [
      "Never share your phone number, address, student ID, or social accounts with a stranger. Contact details are hidden automatically, and social handles stay hidden until you have both chatted a while.",
      "Rude words are masked and blurred. Repeated violations earn strikes, and strikes lead to temporary bans.",
      "Report anyone who is abusive, sexual, scamming, or pretending to be a different gender. Reporting also blocks them, so you will never be matched again.",
      "You are anonymous, but not invisible to the law. Be kind — the stranger is a fellow DIU student.",
    ],
  },
  terms: {
    title: "Terms",
    body: [
      "StrangersDIU is an unofficial student project for Daffodil International University students. It is not run by the university.",
      "You must be 18 or older. Do not harass, threaten, scam, or share sexual content. Do not try to identify or stalk another user.",
      "Chats are deleted when they end, except reported chats, which may be kept for review. Saved chats stay only on your own device.",
      "We may block devices that break these rules. The service is provided as-is, free of charge.",
    ],
  },
  privacy: {
    title: "Privacy",
    body: [
      "No account is created. Your browser keeps a random ID, your gender choice, saved chats, and friends on your own device.",
      "Chat messages exist on the server only while the chat is alive. When a chat ends, its messages are deleted, except for reported chats kept for safety review.",
      "We do not sell data and we do not show ads. Basic technical logs may be kept briefly to stop abuse and fix errors.",
    ],
  },
  updates: {
    title: "Updates",
    body: [
      "Version 0.1 — first release for DIU students: anonymous matching, Male/Female selection with gender reveal after a few messages, phone-first chat, network-drop protection, safety filter, report/block, save chat, and dark mode.",
      "More updates are coming. Use Feedback to tell us what you want next.",
    ],
  },
};

const REPORT_REASONS = [
  "Rude or abusive",
  "Sexual content",
  "Scam, spam or selling",
  "Fake gender",
  "Bot or AI",
  "Under 18 / unsafe",
  "Something else",
];

const ICEBREAKERS = [
  "Assalamu alaikum! Kon department theke bolcho?",
  "Kon semester-e acho?",
  "Ajke campus-e class chilo?",
  "Exam preparation kemon choltese?",
  "DIU-r kon jayga ta tomar favourite?",
];

const FUN_GAMES: { name: string; icon: string; prompts: string[] }[] = [
  {
    name: "Would You Rather — DIU Edition", icon: "🤔",
    prompts: [
      "Would you rather: 8 AM class every day, or one 6-hour lab every Friday?",
      "Would you rather: group project-e shob kaj nije kora, or presentation-e eka kotha bola?",
      "Would you rather: canteen-er khichuri free for a month, or library-te permanent seat?",
      "Would you rather: exam-e 1 ghonta extra time, or question age theke jana?",
      "Would you rather: campus-e brishti-te bhija, or gorome bus-er jonno wait kora?",
    ],
  },
  {
    name: "Truth — Safe Edition", icon: "💬",
    prompts: [
      "Truth: DIU-te tomar shobcheye moja-r memory konta?",
      "Truth: Kon subject ta tumi ekhono bujho nai, kintu pass kore geso?",
      "Truth: Class-e ghumiye porar record ache naki?",
      "Truth: Assignment last night-e korar record koto bar?",
      "Truth: Campus-er kon jayga ta tomar secret favourite?",
    ],
  },
  {
    name: "This or That", icon: "⚖️",
    prompts: [
      "This or that: Cha naki Coffee?",
      "This or that: Morning class naki Evening class?",
      "This or that: Library naki Canteen adda?",
      "This or that: Online class naki Campus class?",
      "This or that: Biriyani naki Khichuri?",
    ],
  },
  {
    name: "2 Truths 1 Lie", icon: "🕵️",
    prompts: [
      "2 Truths 1 Lie kheli! Ami 3 ta kotha bolbo, tumi guess korba konta lie. Ready?",
      "Emoji story: shudhu emoji diye tomar ajker din ta bujhao, ami guess kori!",
      "Guess my department — 3 ta hint dibo, tumi guess koro!",
      "Guess my semester — hint: amar exam schedule shunlei bujhba!",
    ],
  },
];

const DAILY_QUESTIONS = [
  "DIU-te tomar favourite adda-r jayga konta?",
  "Exam-er age rat jege pora, naki bhor-e utha?",
  "Kon teacher-er class shobcheye moja lage?",
  "Canteen-er kon khabar ta must-try?",
  "Group project-e tumi kon type: leader, worker, naki last-night hero?",
  "Campus-e brishti hole ki koro?",
  "Ekta course jeta shobar jibon kothin kore dise?",
];

const FB_REACTIONS = [
  { emoji: "👍", label: "Like" },
  { emoji: "❤️", label: "Love" },
  { emoji: "🥰", label: "Care" },
  { emoji: "😂", label: "Haha" },
  { emoji: "😮", label: "Wow" },
  { emoji: "😢", label: "Sad" },
  { emoji: "😡", label: "Angry" },
];

function getUserId(): string {
  let id = localStorage.getItem("sd_uid");
  if (!id) {
    id = Math.random().toString(36).slice(2) + Date.now().toString(36);
    localStorage.setItem("sd_uid", id);
  }
  return id;
}

export default function Page() {
  const [screen, setScreen] = useState<Screen>("home");
  const [theme, setTheme] = useState("light");
  const [online, setOnline] = useState(1);
  const [gender, setGender] = useState<"male" | "female">("male");
  const [agree, setAgree] = useState(false);
  const [server, setServer] = useState<any>(null);
  const [input, setInput] = useState("");
  const [netIssue, setNetIssue] = useState(false);
  const [pending, setPending] = useState<any[]>([]);
  const [sheet, setSheet] = useState<string | null>(null);
  const [nextSure, setNextSure] = useState(false);
  const [replyTo, setReplyTo] = useState<any>(null);
  const [activeMsg, setActiveMsg] = useState<string | null>(null);
  const [revealed, setRevealed] = useState<Record<string, boolean>>({});
  const [feedbackText, setFeedbackText] = useState("");
  const [feedbackDone, setFeedbackDone] = useState(false);
  const [saved, setSaved] = useState<any[]>([]);
  const [friends, setFriends] = useState<any[]>([]);
  const [notice, setNotice] = useState("");
  const uidRef = useRef("");
  const screenRef = useRef<Screen>("home");
  const pendingRef = useRef<any[]>([]);
  const lastTypingRef = useRef(0);
  const pressTimerRef = useRef<any>(null);
  const dragRef = useRef<{ id: string; startX: number; startY: number; dx: number; mine: boolean } | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const wrapRefs = useRef<Record<string, HTMLDivElement | null>>({});
  screenRef.current = screen;
  pendingRef.current = pending;

  useEffect(() => {
    uidRef.current = getUserId();
    const t = localStorage.getItem("sd_theme") || "light";
    setTheme(t);
    document.documentElement.dataset.theme = t;
    const g = localStorage.getItem("sd_gender");
    if (g === "male" || g === "female") setGender(g);
    try {
      const q = JSON.parse(localStorage.getItem("sd_queue") || "[]");
      setPending(q);
      const sv = JSON.parse(localStorage.getItem("sd_saved") || "[]").filter(
        (s: any) => Date.now() - s.ts < 86400_000
      );
      setSaved(sv);
      setFriends(JSON.parse(localStorage.getItem("sd_friends") || "[]"));
    } catch {}
    const onOffline = () => setNetIssue(true);
    const onOnline = () => flushQueue();
    window.addEventListener("offline", onOffline);
    window.addEventListener("online", onOnline);
    return () => {
      window.removeEventListener("offline", onOffline);
      window.removeEventListener("online", onOnline);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const api = useCallback(async (action: string, payload: any = {}) => {
    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, userId: uidRef.current, ...payload }),
      });
      if (!res.ok) throw new Error("bad response");
      const data = await res.json();
      setNetIssue(false);
      if (data.online) setOnline(data.online);
      setServer(data);
      return data;
    } catch {
      // Network dropped: keep the chat alive, show "network issue, wait".
      setNetIssue(true);
      return null;
    }
  }, []);

  const flushQueue = useCallback(async () => {
    const q = pendingRef.current;
    if (!q.length) return;
    for (const m of [...q]) {
      const data = await api("send", { text: m.text, clientId: m.clientId, replyTo: m.replyTo });
      if (data) {
        setPending((p) => {
          const next = p.filter((x) => x.clientId !== m.clientId);
          localStorage.setItem("sd_queue", JSON.stringify(next));
          return next;
        });
      } else break;
    }
  }, [api]);

  // Heartbeat / polling. This is also what keeps the chat alive on a weak network.
  useEffect(() => {
    const tick = async () => {
      if (!uidRef.current) return;
      const data = await api("poll");
      if (!data) return;
      if (data.status === "chatting" && screenRef.current !== "chat") setScreen("chat");
      if (data.status === "waiting" && screenRef.current === "chat") setScreen("waiting");
      if (data.status === "idle" && (screenRef.current === "chat" || screenRef.current === "waiting")) {
        setScreen("ended");
      }
      if (pendingRef.current.length) flushQueue();
    };
    let stopped = false;
    let timer: ReturnType<typeof setTimeout>;
    const loop = async () => {
      await tick();
      if (stopped) return;
      // Poll fast only while chatting; slow on home/idle and in background
      // tabs. This is what lets ~1k active students share one backend.
      const scr = screenRef.current;
      const delay = document.hidden ? 15000 : scr === "chat" ? 1500 : scr === "waiting" ? 2000 : 8000;
      timer = setTimeout(loop, delay);
    };
    loop();
    return () => { stopped = true; clearTimeout(timer); };
  }, [api, flushQueue]);

  const messages: any[] = server?.chat?.messages ?? [];
  useEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages.length, pending.length, screen]);

  // Mobile keyboard fix: lock the page in chat mode and size the app to the
  // visual viewport, so opening the keyboard shrinks only the message area.
  // The header stays put, the composer sits on the keyboard, no page scroll.
  useEffect(() => {
    if (screen !== "chat") return;
    const root = document.documentElement;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const vv = window.visualViewport;
    const apply = () => {
      const h = vv ? vv.height : window.innerHeight;
      root.style.setProperty("--app-height", `${Math.round(h)}px`);
      window.scrollTo(0, 0);
      const el = scrollRef.current;
      if (el) el.scrollTop = el.scrollHeight;
    };
    apply();
    vv?.addEventListener("resize", apply);
    vv?.addEventListener("scroll", apply);
    window.addEventListener("resize", apply);
    return () => {
      document.body.style.overflow = prevOverflow;
      root.style.removeProperty("--app-height");
      vv?.removeEventListener("resize", apply);
      vv?.removeEventListener("scroll", apply);
      window.removeEventListener("resize", apply);
    };
  }, [screen]);

  // Remember a confirmed friend on this device.
  useEffect(() => {
    if (server?.chat?.friends && server?.partner) {
      const key = server.chat.id;
      setFriends((f) => {
        if (f.some((x) => x.chatId === key)) return f;
        const next = [{ chatId: key, gender: server.partner.gender, ts: Date.now() }, ...f];
        localStorage.setItem("sd_friends", JSON.stringify(next));
        return next;
      });
    }
  }, [server?.chat?.friends, server?.chat?.id, server?.partner]);

  // Long-press a message -> Facebook-style reaction bar.
  // Swipe right on a stranger's message / swipe left on your own -> reply.
  function msgPointerDown(e: React.PointerEvent, m: any) {
    try { (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); } catch {}
    dragRef.current = { id: m.id, startX: e.clientX, startY: e.clientY, dx: 0, mine: m.mine };
    clearTimeout(pressTimerRef.current);
    pressTimerRef.current = setTimeout(() => {
      setActiveMsg(m.id);
      if (navigator.vibrate) navigator.vibrate(25);
    }, 480);
  }
  function msgPointerMove(e: React.PointerEvent, m: any) {
    const d = dragRef.current;
    if (!d || d.id !== m.id) return;
    const dx = e.clientX - d.startX;
    const dy = e.clientY - d.startY;
    if (Math.abs(dx) > 10 || Math.abs(dy) > 14) clearTimeout(pressTimerRef.current);
    if (Math.abs(dy) > Math.abs(dx) * 1.4 && Math.abs(d.dx) < 6) return; // vertical scroll wins
    // Resistance past the trigger point, like Messenger.
    const raw = m.mine ? Math.min(0, dx) : Math.max(0, dx);
    const clamped = Math.sign(raw) * Math.min(84, Math.abs(raw) * (Math.abs(raw) > 54 ? 0.55 : 1));
    d.dx = clamped;
    const el = wrapRefs.current[m.id];
    if (el) {
      el.style.transition = "none";
      el.style.transform = `translateX(${clamped}px)`;
      const hint = el.querySelector<HTMLElement>(".swipe-hint");
      if (hint) hint.style.opacity = String(Math.min(1, Math.abs(clamped) / 54));
    }
  }
  function msgPointerUp(m: any) {
    clearTimeout(pressTimerRef.current);
    const d = dragRef.current;
    dragRef.current = null;
    const el = wrapRefs.current[m.id];
    if (el) {
      el.style.transition = "transform .28s cubic-bezier(.2,.9,.25,1.15)";
      el.style.transform = "translateX(0px)";
      const hint = el.querySelector<HTMLElement>(".swipe-hint");
      if (hint) hint.style.opacity = "0";
    }
    if (d && Math.abs(d.dx) >= 40) {
      setReplyTo(m);
      if (navigator.vibrate) navigator.vibrate(20);
      setTimeout(() => inputRef.current?.focus(), 60);
    }
  }

  function toggleTheme() {
    const t = theme === "light" ? "dark" : "light";
    setTheme(t);
    document.documentElement.dataset.theme = t;
    localStorage.setItem("sd_theme", t);
  }

  async function startChat() {
    localStorage.setItem("sd_gender", gender);
    setNotice("");
    const data = await api("join", { gender });
    if (data?.banned || data?.bannedUntil > Date.now()) {
      setNotice("You are temporarily banned for breaking the rules. Please come back later.");
      return;
    }
    setScreen(data?.status === "chatting" ? "chat" : "waiting");
  }

  async function sendText(text: string) {
    const clean = text.trim();
    if (!clean) return;
    const msg = {
      clientId: Math.random().toString(36).slice(2) + Date.now().toString(36),
      text: clean.slice(0, 1000),
      replyTo: replyTo ? { id: replyTo.id, text: replyTo.text, mine: Boolean(replyTo.mine) } : null,
      ts: Date.now(),
    };
    setReplyTo(null);
    const data = await api("send", msg);
    if (!data) {
      // Offline: queue it. It will send itself when the network returns.
      setPending((p) => {
        const next = [...p, msg];
        localStorage.setItem("sd_queue", JSON.stringify(next));
        return next;
      });
    }
  }

  async function doNext() {
    if (!nextSure) {
      setNextSure(true);
      setTimeout(() => setNextSure(false), 3500);
      return;
    }
    setNextSure(false);
    setPending([]);
    localStorage.setItem("sd_queue", "[]");
    const data = await api("next");
    setScreen(data?.status === "chatting" ? "chat" : "waiting");
  }

  async function doEnd(action: string, payload: any = {}) {
    setSheet(null);
    await api(action, payload);
    setScreen("ended");
  }

  function saveChat() {
    if (!messages.length) return;
    const today = saved.filter((s) => new Date(s.ts).toDateString() === new Date().toDateString());
    if (today.length >= 5) {
      setNotice("You can save up to 5 chats a day.");
      return;
    }
    const entry = {
      ts: Date.now(),
      partnerGender: server?.partner?.gender ?? "stranger",
      messages: messages.map((m) => ({ mine: m.mine, text: m.text })),
    };
    const next = [entry, ...saved].slice(0, 20);
    setSaved(next);
    localStorage.setItem("sd_saved", JSON.stringify(next));
    setNotice("Chat saved on this device for 24 hours.");
    setSheet(null);
  }

  const partner = server?.partner;
  const chat = server?.chat;
  const canFriend = chat && chat.myCount >= 10 && chat.partnerCount >= 10 && !chat.friends;

  const footer = (
    <>
      <div className="footer">
        {["help", "safety", "terms", "privacy", "updates"].map((k) => (
          <button key={k} onClick={() => setSheet(k)}>{INFO[k].title}</button>
        ))}
        <button onClick={() => { setFeedbackDone(false); setSheet("feedback"); }}>Feedback</button>
      </div>
      <div className="unofficial">
        StrangersDIU is an unofficial student project for DIU students — not run by Daffodil International University.
      </div>
    </>
  );

  return (
    <div className={`wrap ${screen === "chat" ? "chat-mode" : ""}`}>
      {screen !== "chat" && (
      <div className="topbar">
        <div className="brand">
          <LogoTile size={44} />
          <div>
            <div className="name">Strangers<b>DIU</b></div>
            <div className="sub">Anonymous chat for DIU students</div>
          </div>
        </div>
        <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
          <span className="online-pill top-online"><span className="dot" /> {online} online</span>
          <button className="iconbtn" aria-label="Friends and saved chats" onClick={() => setSheet("friends")}><Users size={21} /></button>
          <button className="iconbtn" aria-label="Toggle dark mode" onClick={toggleTheme}>{theme === "light" ? <Moon size={20} /> : <Sun size={20} />}</button>
          <button className="iconbtn" aria-label="Menu" onClick={() => setSheet("mainMenu")}><Menu size={21} /></button>
        </div>
      </div>
      )}

      {netIssue && screen !== "chat" && (
        <div className="banner network" style={{ marginBottom: 12 }}>
          <span className="pulse" /> Network issue — wait, reconnecting… Your place is kept.
        </div>
      )}
      {notice && (
        <div className="banner info" style={{ marginBottom: 12 }}>
          <span className="pulse" /> {notice}
        </div>
      )}

      {screen === "home" && (
        <>
          <div className="card hero">
            <div className="eyebrow"><GraduationCap size={15} /> DIU students · Anonymous · No login</div>
            <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
              <LogoTile size={72} />
              <div style={{ textAlign: "left" }}>
                <div style={{ fontSize: 36, fontWeight: 850, letterSpacing: "-0.03em", lineHeight: 1 }}>Strangers<span style={{ color: "var(--green)" }}>DIU</span></div>
                <div style={{ color: "var(--muted)", fontSize: 14.5, marginTop: 5 }}>Campus-er stranger, ek click-e</div>
              </div>
            </div>
            <h1>Talk to a fellow DIU student, anonymously.</h1>
            <p>
              No login. No name. No photo. Just you and another Daffodil International
              University student, matched at random for a real conversation.
            </p>
            <div className="online-pill big-online"><span className="dot" /> <b>{online}</b>&nbsp;DIU student{online === 1 ? "" : "s"} online now</div>
            <button className="bigbtn" onClick={() => setScreen("rules")}>Start chatting →</button>
            <div className="trust">
              <div><b><GraduationCap size={17} /> Made for DIU</b>Designed mainly for DIU students, campus life and exam-season talks.</div>
              <div><b><VenetianMask size={17} /> Fully anonymous</b>No account, no profile. Nothing to sign up for.</div>
              <div><b><WifiOff size={17} /> Weak network? No problem</b>Your chat does not disconnect — it waits and reconnects.</div>
              <div><b><ShieldCheck size={17} /> Safety first</b>Contact details hidden, rude words blurred, report &amp; block built in.</div>
            </div>
            <p style={{ marginTop: 18, fontSize: 13.5 }}>18+ only · Be kind to your fellow student</p>
          </div>
          <div className="card" style={{ marginTop: 14, textAlign: "center", padding: "20px 18px" }}>
            <div className="label" style={{ marginTop: 0 }}>Today's campus question</div>
            <div style={{ fontSize: 19, fontWeight: 750, lineHeight: 1.45 }}>
              {DAILY_QUESTIONS[new Date().getDate() % DAILY_QUESTIONS.length]}
            </div>
            <p className="lead" style={{ margin: "8px 0 0" }}>Discuss it anonymously with a stranger — plus fun games inside the chat.</p>
          </div>
          {footer}
        </>
      )}

      {screen === "rules" && (
        <div className="card">
          <h2 className="title">Before you start</h2>
          <p className="lead">A few quick rules keep StrangersDIU safe and friendly for every DIU student.</p>
          <ul className="rules">
            <li>Be respectful. No abuse, harassment, or sexual content.</li>
            <li>Do not share your phone number, student ID, or social accounts.</li>
            <li>Choose your gender honestly — fake gender can be reported.</li>
            <li>You can leave any chat instantly with the Next button.</li>
          </ul>

          <div className="label">I am</div>
          <div className="choices">
            <button className={`choice ${gender === "male" ? "on" : ""}`} onClick={() => setGender("male")}>
              <Mars size={20} /> Male<small>Hidden at first</small>
            </button>
            <button className={`choice ${gender === "female" ? "on" : ""}`} onClick={() => setGender("female")}>
              <Venus size={20} /> Female<small>Hidden at first</small>
            </button>
          </div>

          <div className="note">
            No partner choice — matching is random, so everyone gets matched fast.
            Gender stays hidden while you start talking, and is revealed to both of
            you after 10 messages in total. If someone lied, you will see it then.
          </div>

          <label className="checkrow">
            <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} />
            <span>I am 18 or older, I am a DIU student (not a bot), and I agree to the Terms and Safety rules.</span>
          </label>
          <button className="bigbtn" disabled={!agree} onClick={startChat}>Find a stranger →</button>
          <button className="ghostbtn" onClick={() => setScreen("home")}>Back</button>
        </div>
      )}

      {screen === "waiting" && (
        <div className="card waiting">
          <div className="loader" role="status" aria-label="Finding a stranger">
            <span className="ripple" /><span className="ripple r2" />
            <span className="orbit"><i className="bub b1" /><i className="bub b2" /></span>
            <span className="loader-core">S</span>
          </div>
          <h2>Finding a DIU stranger for you…</h2>
          <p>Matching you with the next free DIU student. This usually takes a few seconds.</p>
          <p style={{ marginTop: 12 }}><span className="online-pill"><span className="dot" /> {online} online now</span></p>
          <button className="ghostbtn" onClick={async () => { await api("cancelWait"); setScreen("home"); }}>Cancel</button>
        </div>
      )}

      {screen === "chat" && (
        <div className="chat-shell">
          <div className="chat-head">
            <LogoTile size={38} />
            <div className="who">
              <b>Chatting with a {partner?.gender ? `${partner.gender} ` : "DIU "}stranger</b>
              <span className="online-line">{partner?.reconnecting ? "Partner's network is weak…" : partner?.typing ? "Typing…" : <><span className="dot inline-dot" /><b>{online} online</b><span className="online-sep">·</span>anonymous</>}</span>
            </div>
            {partner?.gender ? (
              <span className="gender-pill">{partner.gender === "female" ? <Venus size={14} /> : <Mars size={14} />} {partner.gender === "female" ? "Female" : "Male"}</span>
            ) : (
              <span className="gender-pill"><EyeOff size={14} /> Gender hidden</span>
            )}
            <button className="iconbtn plain" aria-label="Chat menu" onClick={() => setSheet("menu")}><Menu size={23} /></button>
          </div>

          {netIssue && (
            <div className="banner network">
              <span className="pulse" /> Network issue — wait, reconnecting… Your chat is safe, it will not disconnect.
            </div>
          )}
          {!netIssue && partner?.reconnecting && (
            <div className="banner network">
              <span className="pulse" /> Your partner's network is unstable — waiting for them to reconnect…
            </div>
          )}
          {chat?.friends && (
            <div className="banner info"><span className="pulse" /> You are now friends on StrangersDIU</div>
          )}
          {chat?.genderRevealed && partner?.gender && (
            <div className="banner info small-bar">
              <Sparkles size={14} /> Gender revealed: your stranger is {partner.gender === "female" ? "Female" : "Male"}.
            </div>
          )}
          {chat && !chat.genderRevealed && (
            <div className="banner info small-bar">
              <EyeOff size={14} /> Gender hidden — reveals at {chat.revealAtTotal ?? 10} messages ({(chat.myCount ?? 0) + (chat.partnerCount ?? 0)}/{chat.revealAtTotal ?? 10})
            </div>
          )}
          {canFriend && (
            <div className="banner info">
              <span style={{ flex: 1 }}>
                {chat.friendRequestedByPartner
                  ? "Your stranger wants to be friends. Accept?"
                  : chat.friendRequestedByMe
                    ? "Friend request sent. Waiting for your stranger…"
                    : "Good conversation! You can add this stranger as a friend."}
              </span>
              {!chat.friendRequestedByMe && (
                <button className="nextbtn" onClick={() => api("friend")}>
                  {chat.friendRequestedByPartner ? "Accept" : "Add friend"}
                </button>
              )}
            </div>
          )}

          <div
            className="messages"
            ref={scrollRef}
            onClick={(e) => { if (e.target === e.currentTarget) setActiveMsg(null); }}
          >
            <div className="sys">
              You are now chatting with an anonymous DIU student. Say salaam, be kind,
              and never share personal details. Long-press a message to react. Swipe a message sideways to reply.
            </div>
            {messages.map((m: any, i: number) => (
              <div key={m.id}>
                <div className={`row ${m.mine ? "me" : "them"}`}>
                  <div
                    className="bubble-wrap"
                    ref={(el) => { wrapRefs.current[m.id] = el; }}
                    onPointerDown={(e) => msgPointerDown(e, m)}
                    onPointerMove={(e) => msgPointerMove(e, m)}
                    onPointerUp={() => msgPointerUp(m)}
                    onPointerCancel={() => msgPointerUp(m)}
                    onContextMenu={(e) => { e.preventDefault(); setActiveMsg(m.id); }}
                  >
                    <span className={`swipe-hint ${m.mine ? "right" : "left"}`} style={{ opacity: 0 }}><Reply size={18} /></span>
                    <div className="bubble">
                      {m.replyTo && (
                        <div className="quote">
                          <b>{m.replyTo.mine ? "You" : "Stranger"}</b>
                          <span>{m.replyTo.text}</span>
                        </div>
                      )}
                      {m.blurred && !m.mine && !revealed[m.id] ? (
                        <>
                          <span className="blurred">{m.text}</span>
                          <br />
                          <button className="reveal" onClick={(e) => { e.stopPropagation(); setRevealed((r) => ({ ...r, [m.id]: true })); }}>
                            Hidden by safety filter — tap to reveal
                          </button>
                        </>
                      ) : (
                        m.text
                      )}
                      {m.linkWarning && <span className="linkwarn">Link shown as text only. Do not open links from strangers.</span>}
                      {m.reaction && <span className="reaction">{m.reaction}</span>}
                    </div>
                    {m.mine && i === messages.length - 1 && (
                      <div className="meta">{m.seen ? "Seen" : "Sent"}</div>
                    )}
                  </div>
                </div>
              </div>
            ))}
            {pending.map((m) => (
              <div key={m.clientId} className="row me">
                <div className="bubble-wrap">
                  <div className="bubble" style={{ opacity: 0.65 }}>{m.text}</div>
                  <div className="meta">Waiting for network… will send automatically</div>
                </div>
              </div>
            ))}
            {partner?.typing && <div className="typing">Stranger is typing…</div>}
          </div>

          {messages.length === 0 && (
            <div className="icebreakers">
              {ICEBREAKERS.map((t) => (
                <button key={t} onClick={() => sendText(t)}>{t}</button>
              ))}
            </div>
          )}

          {activeMsg && (
            <div className="react-bar">
              {FB_REACTIONS.map((r) => (
                <button
                  key={r.label}
                  title={r.label}
                  aria-label={r.label}
                  onClick={async () => { await api("react", { messageId: activeMsg, reaction: r.emoji }); setActiveMsg(null); }}
                >
                  {r.emoji}
                </button>
              ))}
              <button className="react-close" aria-label="Close reactions" onClick={() => setActiveMsg(null)}>
                <X size={16} />
              </button>
            </div>
          )}

          {replyTo && (
            <div className="reply-bar">
              <div className="reply-text">
                <b>Replying to {replyTo.mine ? "Yourself" : "Stranger"}</b>
                <span>{replyTo.text}</span>
              </div>
              <button aria-label="Cancel reply" onClick={() => setReplyTo(null)}><X size={16} /></button>
            </div>
          )}

          <div className="composer">
            <button className={`nextbtn ${nextSure ? "sure" : ""}`} onClick={doNext}>
              {nextSure ? "Sure?" : "Next"}
            </button>
            <button
              className="funbtn"
              aria-label="Fun games"
              title="Fun games"
              onClick={() => setSheet("fun")}
            >
              <Dices size={22} />
            </button>
            <textarea
              ref={inputRef}
              value={input}
              rows={1}
              placeholder="Type a message…"
              onChange={(e) => {
                setInput(e.target.value);
                const t = Date.now();
                if (t - lastTypingRef.current > 2000) {
                  lastTypingRef.current = t;
                  api("typing");
                }
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  sendText(input);
                  setInput("");
                }
              }}
            />
            <button
              className="sendbtn"
              aria-label="Send"
              disabled={!input.trim()}
              onClick={() => { sendText(input); setInput(""); }}
            >
              <SendHorizontal size={21} />
            </button>
          </div>
        </div>
      )}

      {screen === "ended" && (
        <>
          <div className="card waiting">
            <h2>Chat ended</h2>
            <p>
              {server?.lastEndReason === "disconnected"
                ? "Your stranger's network did not come back, so the chat was closed."
                : server?.lastEndReason === "reported"
                  ? "Thanks for reporting. That stranger is blocked and will not match with you again."
                  : "Hope it was a good conversation with your fellow DIU student."}
            </p>
            <button className="bigbtn" onClick={startChat}>Start a new chat →</button>
            {messages.length > 0 && <button className="ghostbtn" onClick={saveChat}>Save this chat</button>}
            <button className="ghostbtn" onClick={() => setScreen("rules")}>Change my gender</button>
            <button className="ghostbtn" onClick={() => setScreen("home")}>Home</button>
          </div>
          {footer}
        </>
      )}

      {sheet && (
        <div className="overlay" onClick={() => setSheet(null)}>
          <div className="sheet" onClick={(e) => e.stopPropagation()}>
            {sheet === "mainMenu" && (
              <>
                <h2>Menu</h2>
                <button className="menu-item" onClick={() => setSheet("friends")}><Users size={17} /> Friends &amp; saved chats</button>
                <button className="menu-item" onClick={() => { toggleTheme(); setSheet(null); }}>{theme === "light" ? <Moon size={17} /> : <Sun size={17} />} {theme === "light" ? "Dark mode" : "Light mode"}</button>
                <button className="menu-item" onClick={() => setSheet("help")}><ShieldCheck size={17} /> Help</button>
                <button className="menu-item" onClick={() => setSheet("safety")}><ShieldCheck size={17} /> Safety</button>
                <button className="menu-item" onClick={() => setSheet("terms")}><Bookmark size={17} /> Terms</button>
                <button className="menu-item" onClick={() => setSheet("privacy")}><EyeOff size={17} /> Privacy</button>
                <button className="menu-item" onClick={() => setSheet("updates")}><Sparkles size={17} /> Updates</button>
                <button className="menu-item" onClick={() => { setFeedbackDone(false); setSheet("feedback"); }}><Dices size={17} /> Feedback</button>
                <button className="ghostbtn" onClick={() => setSheet(null)}>Close</button>
              </>
            )}
            {sheet === "menu" && (
              <>
                <h2>Chat options</h2>
                <button className="menu-item" onClick={() => setSheet("fun")}><Dices size={17} /> Fun games</button>
                <button className="menu-item" onClick={saveChat}><Bookmark size={17} /> Save chat (24 hours, this device)</button>
                <button className="menu-item" onClick={() => setSheet("friends")}><Users size={17} /> Friends &amp; saved chats</button>
                <button className="menu-item" onClick={() => setSheet("safety")}><ShieldCheck size={17} /> Safety</button>
                <button className="menu-item" onClick={() => { setSheet(null); doNext(); }}><SkipForward size={17} /> Next stranger</button>
                <button className="menu-item" onClick={() => doEnd("end")}><LogOut size={17} /> End chat</button>
                <button className="menu-item danger" onClick={() => doEnd("block")}><Ban size={17} /> Block this stranger</button>
                <button className="menu-item danger" onClick={() => setSheet("report")}><Flag size={17} /> Report this stranger</button>
                <button className="ghostbtn" onClick={() => setSheet(null)}>Close</button>
              </>
            )}
            {sheet === "report" && (
              <>
                <h2>Report this stranger</h2>
                <p className="muted">Reporting ends the chat, blocks this person forever, and saves the chat for safety review.</p>
                {REPORT_REASONS.map((r) => (
                  <button key={r} className="menu-item" onClick={() => doEnd("report", { reason: r })}>{r}</button>
                ))}
                <button className="ghostbtn" onClick={() => setSheet(null)}>Cancel</button>
              </>
            )}
            {sheet === "friends" && (
              <>
                <h2>Friends &amp; saved chats</h2>
                <p className="muted">Stored only on this device. Saved chats disappear after 24 hours.</p>
                {friends.length === 0 && saved.length === 0 && (
                  <p>No friends or saved chats yet. Chat well with a stranger (10+ messages each) to add them as a friend.</p>
                )}
                {friends.map((f, i) => (
                  <div key={i} className="saved-item">
                    Friend — {f.gender === "female" ? "Female" : "Male"} stranger
                    <div className="muted">Added {new Date(f.ts).toLocaleString()}</div>
                  </div>
                ))}
                {saved.map((s, i) => (
                  <div key={i} className="saved-item">
                    Saved chat with a {s.partnerGender} stranger
                    <div className="muted">{new Date(s.ts).toLocaleString()} · {s.messages.length} messages</div>
                    <div style={{ marginTop: 6 }}>
                      {s.messages.slice(-3).map((m: any, j: number) => (
                        <div key={j}>{m.mine ? "You" : "Stranger"}: {m.text}</div>
                      ))}
                    </div>
                  </div>
                ))}
                <button className="ghostbtn" onClick={() => setSheet(null)}>Close</button>
              </>
            )}
            {sheet === "fun" && (
              <>
                <h2>Fun games</h2>
                <p className="muted">Tap a game — a random prompt will be sent to your stranger. Have fun, keep it kind.</p>
                {FUN_GAMES.map((g) => (
                  <button
                    key={g.name}
                    className="menu-item"
                    onClick={() => {
                      const prompt = g.prompts[Math.floor(Math.random() * g.prompts.length)];
                      setSheet(null);
                      sendText(`${g.icon} ${g.name}: ${prompt}`);
                    }}
                  >
                    <span style={{ fontSize: 20 }}>{g.icon}</span> {g.name}
                  </button>
                ))}
                <button className="ghostbtn" onClick={() => setSheet(null)}>Close</button>
              </>
            )}
            {sheet === "feedback" && (
              <>
                <h2>Feedback</h2>
                {feedbackDone ? (
                  <p>Thank you! Your feedback was sent.</p>
                ) : (
                  <>
                    <p className="muted">Problem, idea, or anything else — tell us. No name needed.</p>
                    <textarea
                      rows={5}
                      maxLength={1000}
                      placeholder="Write your feedback…"
                      value={feedbackText}
                      onChange={(e) => setFeedbackText(e.target.value)}
                    />
                    <button
                      className="bigbtn"
                      disabled={!feedbackText.trim()}
                      onClick={async () => {
                        await api("feedback", { type: "general", text: feedbackText });
                        setFeedbackText("");
                        setFeedbackDone(true);
                      }}
                    >
                      Send feedback
                    </button>
                  </>
                )}
                <button className="ghostbtn" onClick={() => setSheet(null)}>Close</button>
              </>
            )}
            {INFO[sheet] && (
              <>
                <h2>{INFO[sheet].title}</h2>
                {INFO[sheet].body.map((p, i) => <p key={i}>{p}</p>)}
                <button className="ghostbtn" onClick={() => setSheet(null)}>Close</button>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
