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

// Run several Redis commands in ONE round trip (matters at 1k users).
async function pipeline(commands: (string | number)[][]): Promise<any[]> {
  const res = await fetch(`${REDIS_URL}/pipeline`, {
    method: "POST",
    headers: { Authorization: `Bearer ${REDIS_TOKEN}`, "Content-Type": "application/json" },
    body: JSON.stringify(commands),
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`Redis pipeline error ${res.status}`);
  const data = await res.json();
  return data.map((d: any) => d.result);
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
    // Presence + waiting-queue indexes keep online count and matching O(1)-ish
    // instead of scanning every user on every poll.
    const cmds: (string | number)[][] = [
      ["SET", `sd:user:${u.id}`, JSON.stringify(u), "EX", 86400],
      ["ZADD", "sd:presence", u.lastSeen, u.id],
    ];
    if (u.status === "waiting") cmds.push(["ZADD", "sd:waiting", u.waitSince ?? u.lastSeen, u.id]);
    else cmds.push(["ZREM", "sd:waiting", u.id]);
    await pipeline(cmds);
    return;
  }
  mem.users.set(u.id, u);
}

let onlineCache = { at: 0, value: 0 };
export async function onlineCount(windowMs: number): Promise<number> {
  // Cached for 10s per instance: the free Redis tier counts every command.
  if (Date.now() - onlineCache.at < 10_000) return onlineCache.value;
  const cutoff = Date.now() - windowMs;
  if (usingRedis) {
    const [, count] = await pipeline([
      ["ZREMRANGEBYSCORE", "sd:presence", "-inf", cutoff],
      ["ZCARD", "sd:presence"],
    ]);
    onlineCache = { at: Date.now(), value: Number(count) || 0 };
    return onlineCache.value;
  }
  onlineCache = { at: Date.now(), value: [...mem.users.values()].filter((u: User) => u.lastSeen >= cutoff).length };
  return onlineCache.value;
}

// One MGET = one Redis command for several records.
export async function getChatAndUser(chatId: string | null, userId: string | null): Promise<[Chat | null, User | null]> {
  if (usingRedis) {
    const keys = [chatId ? `sd:chat:${chatId}` : "sd:none", userId ? `sd:user:${userId}` : "sd:none"];
    const raws: (string | null)[] = await redis(["MGET", ...keys]);
    return [
      raws[0] ? (JSON.parse(raws[0]) as Chat) : null,
      raws[1] ? (JSON.parse(raws[1]) as User) : null,
    ];
  }
  return [
    chatId ? mem.chats.get(chatId) ?? null : null,
    userId ? mem.users.get(userId) ?? null : null,
  ];
}

export async function waitingUsers(limit = 30): Promise<User[]> {
  if (usingRedis) {
    const ids: string[] = (await redis(["ZRANGE", "sd:waiting", 0, limit - 1])) ?? [];
    if (!ids.length) return [];
    const raws: (string | null)[] = await redis(["MGET", ...ids.map((id) => `sd:user:${id}`)]);
    const users: User[] = [];
    const stale: string[] = [];
    raws.forEach((raw, i) => {
      if (raw) users.push(JSON.parse(raw) as User);
      else stale.push(ids[i]);
    });
    if (stale.length) await redis(["ZREM", "sd:waiting", ...stale]);
    return users;
  }
  return [...mem.users.values()]
    .filter((u: User) => u.status === "waiting")
    .sort((a: User, b: User) => (a.waitSince ?? 0) - (b.waitSince ?? 0))
    .slice(0, limit);
}

export async function deleteUser(id: string): Promise<void> {
  if (usingRedis) {
    await pipeline([
      ["DEL", `sd:user:${id}`],
      ["ZREM", "sd:presence", id],
      ["ZREM", "sd:waiting", id],
    ]);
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

// Per-key locks: matching is serialized globally (so nobody is matched
// twice), each chat is serialized on its own key, and polls run in parallel.
// One global lock for everything would cap the site at a few dozen users.
const chains = new Map<string, Promise<any>>();
export function withKeyLock<T>(key: string, fn: () => Promise<T>): Promise<T> {
  if (usingRedis) return withRedisLock(key, fn);
  const prev = chains.get(key) ?? Promise.resolve();
  const run = prev.then(fn, fn);
  chains.set(key, run.catch(() => {}));
  return run;
}
export function withLock<T>(fn: () => Promise<T>): Promise<T> {
  return withKeyLock("match", fn);
}

async function withRedisLock<T>(key: string, fn: () => Promise<T>): Promise<T> {
  const lockKey = `sd:lock:${key}`;
  const token = Math.random().toString(36).slice(2);
  const start = Date.now();
  while (Date.now() - start < 4000) {
    const ok = await redis(["SET", lockKey, token, "NX", "PX", 5000]);
    if (ok === "OK") {
      try {
        return await fn();
      } finally {
        const cur = await redis(["GET", lockKey]);
        if (cur === token) await redis(["DEL", lockKey]);
      }
    }
    await new Promise((r) => setTimeout(r, 40 + Math.random() * 60));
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
