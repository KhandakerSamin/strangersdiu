// Storage layer for StrangersDIU.
// - With Redis REST env vars set (recommended on Vercel): shared Redis,
//   so matching/chat survive across serverless instances and unstable networks.
//   Accepts UPSTASH_REDIS_REST_URL/TOKEN (Upstash console) and
//   KV_REST_API_URL/TOKEN (names the Vercel Marketplace integration sets).
// - Without them: in-memory fallback for local development and small demos.

export type Gender = "male" | "female";
export type Pref = "anyone" | "male" | "female";

export interface User {
  id: string;
  gender: Gender;
  pref: Pref;
  status: "idle" | "waiting" | "chatting";
  chatId: string | null;
  partnerId: string | null;
  lastSeen: number;
  waitSince: number | null;
  expandAnyone: boolean;
  typingUntil: number;
  blocked: string[];
  strikes: number;
  bannedUntil: number;
  lastEndedChatId: string | null;
  lastEndReason: string | null;
}

export interface Message {
  id: string;
  clientId: string;
  from: string;
  text: string;
  ts: number;
  seen: boolean;
  blurred: boolean;
  linkWarning: boolean;
  reaction: string | null;
  replyTo: { id: string; text: string; mine?: boolean } | null;
}

export interface Chat {
  id: string;
  users: [string, string];
  messages: Message[];
  createdAt: number;
  ended: boolean;
  endedBy: string | null;
  endReason: string | null;
  friendRequests: Record<string, boolean>;
  friends: boolean;
}

const REDIS_URL = process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL;
const REDIS_TOKEN = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN;
export const usingRedis = Boolean(REDIS_URL && REDIS_TOKEN);

async function redis(command: (string | number)[]): Promise<any> {
  const res = await fetch(REDIS_URL as string, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${REDIS_TOKEN}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(command),
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`Redis error ${res.status}`);
  const data = await res.json();
  return data.result;
}

// In-memory fallback (kept on globalThis so dev hot-reloads keep state).
const g = globalThis as any;
if (!g.__sdStore) g.__sdStore = { users: new Map(), chats: new Map(), reports: [] as any[] };
const mem = g.__sdStore;

export async function getUser(id: string): Promise<User | null> {
  if (usingRedis) {
    const raw = await redis(["GET", `sd:user:${id}`]);
    return raw ? (JSON.parse(raw) as User) : null;
  }
  return mem.users.get(id) ?? null;
}

export async function saveUser(u: User): Promise<void> {
  if (usingRedis) {
    await redis(["SET", `sd:user:${u.id}`, JSON.stringify(u), "EX", 86400]);
    await redis(["SADD", "sd:users", u.id]);
    return;
  }
  mem.users.set(u.id, u);
}

export async function deleteUser(id: string): Promise<void> {
  if (usingRedis) {
    await redis(["DEL", `sd:user:${id}`]);
    await redis(["SREM", "sd:users", id]);
    return;
  }
  mem.users.delete(id);
}

export async function allUsers(): Promise<User[]> {
  if (usingRedis) {
    const ids: string[] = (await redis(["SMEMBERS", "sd:users"])) ?? [];
    const users: User[] = [];
    for (const id of ids.slice(0, 2000)) {
      const u = await getUser(id);
      if (u) users.push(u);
      else await redis(["SREM", "sd:users", id]);
    }
    return users;
  }
  return [...mem.users.values()];
}

export async function getChat(id: string): Promise<Chat | null> {
  if (usingRedis) {
    const raw = await redis(["GET", `sd:chat:${id}`]);
    return raw ? (JSON.parse(raw) as Chat) : null;
  }
  return mem.chats.get(id) ?? null;
}

export async function saveChat(c: Chat): Promise<void> {
  if (usingRedis) {
    await redis(["SET", `sd:chat:${c.id}`, JSON.stringify(c), "EX", 86400]);
    return;
  }
  mem.chats.set(c.id, c);
}

export async function addReport(r: any): Promise<void> {
  if (usingRedis) {
    await redis(["LPUSH", "sd:reports", JSON.stringify(r)]);
    await redis(["LTRIM", "sd:reports", 0, 999]);
    return;
  }
  mem.reports.unshift(r);
}

export async function addFeedback(f: any): Promise<void> {
  if (usingRedis) {
    await redis(["LPUSH", "sd:feedback", JSON.stringify(f)]);
    await redis(["LTRIM", "sd:feedback", 0, 999]);
    return;
  }
  mem.reports.unshift({ feedback: f });
}

// Serialize mutations so two requests cannot match the same person twice.
let chain: Promise<any> = Promise.resolve();
export function withLock<T>(fn: () => Promise<T>): Promise<T> {
  if (usingRedis) return withRedisLock(fn);
  const run = chain.then(fn, fn);
  chain = run.catch(() => {});
  return run;
}

async function withRedisLock<T>(fn: () => Promise<T>): Promise<T> {
  const token = Math.random().toString(36).slice(2);
  const start = Date.now();
  while (Date.now() - start < 4000) {
    const ok = await redis(["SET", "sd:lock", token, "NX", "PX", 5000]);
    if (ok === "OK") {
      try {
        return await fn();
      } finally {
        const cur = await redis(["GET", "sd:lock"]);
        if (cur === token) await redis(["DEL", "sd:lock"]);
      }
    }
    await new Promise((r) => setTimeout(r, 60));
  }
  return fn(); // never block a student forever because of the lock
}

// Fixed-window rate limiter (per key). Redis-backed when configured so the
// limit holds across serverless instances; in-memory otherwise.
export async function rateLimit(key: string, limit: number, windowSec: number): Promise<boolean> {
  const bucket = Math.floor(Date.now() / (windowSec * 1000));
  const k = `sd:rl:${key}:${bucket}`;
  if (usingRedis) {
    const count = await redis(["INCR", k]);
    if (count === 1) await redis(["EXPIRE", k, windowSec + 5]);
    return count <= limit;
  }
  if (!mem.rates) mem.rates = new Map();
  const cur = (mem.rates.get(k) ?? 0) + 1;
  mem.rates.set(k, cur);
  if (mem.rates.size > 5000) {
    for (const key2 of mem.rates.keys()) if (!key2.endsWith(`:${bucket}`)) mem.rates.delete(key2);
  }
  return cur <= limit;
}
