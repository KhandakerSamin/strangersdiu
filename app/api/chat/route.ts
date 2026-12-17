import { NextRequest, NextResponse } from "next/server";
import {
  User, Chat, Gender, Pref,
  getUser, saveUser, getChat, saveChat, onlineCount, waitingUsers, getChatAndUser,
  addReport, addFeedback, withLock, withKeyLock, rateLimit,
} from "@/lib/store";
import { filterMessage } from "@/lib/filter";

export const dynamic = "force-dynamic";

// A chat is NOT ended just because the network drops. The partner sees
// "network issue, waiting…" and we only give up after this grace period.
const NETWORK_GRACE_MS = 120_000;
const RECONNECTING_AFTER_MS = 7_000;
const WAITING_STALE_MS = 180_000;
// Gender stays hidden at first so people actually talk. It is revealed once
// both sides have chatted a little: 10 messages in total, at least 3 each.
const REVEAL_TOTAL_MESSAGES = 10;
const REVEAL_EACH_MIN = 3;

const now = () => Date.now();
const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36);

function compatible(a: User, b: User): boolean {
  // No partner-gender preference: everyone would pick Female and the queue
  // would break at a 9:1 ratio. Matching is random; gender is revealed later.
  if (a.id === b.id) return false;
  if (a.blocked.includes(b.id) || b.blocked.includes(a.id)) return false;
  return true;
}

async function tryMatch(me: User): Promise<boolean> {
  const candidates = (await waitingUsers(30))
    .filter((u) => u.status === "waiting" && now() - u.lastSeen < WAITING_STALE_MS);
  for (const other of candidates) {
    if (!compatible(me, other)) continue;
    const chat: Chat = {
      id: uid(),
      users: [me.id, other.id],
      messages: [],
      createdAt: now(),
      ended: false,
      endedBy: null,
      endReason: null,
      friendRequests: {},
      friends: false,
    };
    me.status = "chatting"; me.chatId = chat.id; me.partnerId = other.id; me.waitSince = null;
    other.status = "chatting"; other.chatId = chat.id; other.partnerId = me.id; other.waitSince = null;
    await saveChat(chat);
    await saveUser(me);
    await saveUser(other);
    return true;
  }
  return false;
}

async function endChat(me: User, reason: string): Promise<void> {
  if (!me.chatId) return;
  const chat = await getChat(me.chatId);
  if (chat && !chat.ended) {
    chat.ended = true; chat.endedBy = me.id; chat.endReason = reason;
    await saveChat(chat);
  }
  const partner = me.partnerId ? await getUser(me.partnerId) : null;
  if (partner && partner.chatId === me.chatId) {
    partner.status = "idle"; partner.lastEndedChatId = me.chatId;
    partner.lastEndReason = reason; partner.chatId = null; partner.partnerId = null;
    await saveUser(partner);
  }
  me.status = "idle"; me.lastEndedChatId = me.chatId; me.lastEndReason = reason;
  me.chatId = null; me.partnerId = null;
}

async function stateFor(me: User) {
  const online = await onlineCount(30_000);
  let chat: Chat | null = null;
  let partner: User | null = null;
  if (me.chatId) {
    [chat, partner] = await getChatAndUser(me.chatId, me.partnerId);
    if (!chat || chat.ended) partner = null;
  }
  const partnerAwayMs = partner ? now() - partner.lastSeen : 0;
  const myCount = chat ? chat.messages.filter((m) => m.from === me.id).length : 0;
  const partnerCount = chat ? chat.messages.length - myCount : 0;
  const genderRevealed = Boolean(
    chat && myCount + partnerCount >= REVEAL_TOTAL_MESSAGES &&
    myCount >= REVEAL_EACH_MIN && partnerCount >= REVEAL_EACH_MIN
  );
  return {
    ok: true,
    online: Math.max(online, 1),
    status: me.status,
    gender: me.gender,
    pref: me.pref,
    expandAnyone: me.expandAnyone,
    waitMs: me.waitSince ? now() - me.waitSince : 0,
    strikes: me.strikes,
    bannedUntil: me.bannedUntil,
    lastEndReason: me.lastEndReason,
    partner: partner
      ? {
          // Hidden until both sides have chatted enough (see reveal rule above).
          gender: genderRevealed ? partner.gender : null,
          genderRevealed,
          typing: partner.typingUntil > now(),
          reconnecting: partnerAwayMs > RECONNECTING_AFTER_MS && partnerAwayMs <= NETWORK_GRACE_MS,
        }
      : null,
    chat: chat
      ? {
          id: chat.id,
          ended: chat.ended,
          endReason: chat.endReason,
          friends: chat.friends,
          friendRequestedByMe: Boolean(chat.friendRequests[me.id]),
          friendRequestedByPartner: me.partnerId ? Boolean(chat.friendRequests[me.partnerId]) : false,
          myCount,
          partnerCount,
          genderRevealed,
          revealAtTotal: REVEAL_TOTAL_MESSAGES,
          messages: chat.messages.slice(-200).map((m) => ({
            id: m.id, clientId: m.clientId, mine: m.from === me.id, text: m.text,
            ts: m.ts, seen: m.seen, blurred: m.blurred, linkWarning: m.linkWarning,
            reaction: m.reaction, replyTo: m.replyTo,
          })),
        }
      : null,
  };
}

const ACTIONS = new Set(["join", "expand", "cancelWait", "send", "typing", "react", "friend", "next", "end", "block", "report", "poll", "feedback"]);

export async function POST(req: NextRequest) {
  // Reject oversized payloads before parsing (brute-force / abuse guard).
  const len = Number(req.headers.get("content-length") ?? 0);
  if (len > 8192) return NextResponse.json({ ok: false, error: "too large" }, { status: 413 });
  const body = await req.json().catch(() => ({}));
  const action = String(body.action ?? "");
  const userId = String(body.userId ?? "").slice(0, 64);
  if (!ACTIONS.has(action)) return NextResponse.json({ ok: false, error: "bad action" }, { status: 400 });
  if (!/^[A-Za-z0-9_-]{8,64}$/.test(userId)) return NextResponse.json({ ok: false, error: "missing user" }, { status: 400 });

  // Rate limits. Per-user limits stop one device flooding; per-IP limits are
  // generous because a whole campus can share one NAT address.
  const ip = (req.headers.get("x-forwarded-for") ?? "unknown").split(",")[0].trim().slice(0, 45);
  const limits: Record<string, [number, number]> = {
    // action: [per-user per minute, per-IP per minute]
    send: [30, 3000], join: [12, 1200], next: [20, 2000], react: [40, 4000],
    report: [5, 500], feedback: [5, 500], friend: [10, 1000], block: [10, 1000],
    // poll/typing are throttled by the client interval + lastSeen check,
    // not Redis counters, to protect the free-tier command quota.
  };
  const lim = limits[action];
  if (lim) {
    const [userOk, ipOk] = await Promise.all([
      rateLimit(`u:${action}:${userId}`, lim[0], 60),
      rateLimit(`ip:${action}:${ip}`, lim[1], 60),
    ]);
    if (!userOk || !ipOk) {
      return NextResponse.json({ ok: false, error: "slow down", rateLimited: true }, { status: 429 });
    }
  }

  const run = async () => {
    let me = await getUser(userId);

    if (action === "feedback") {
      await addFeedback({ userId, type: body.type, text: String(body.text ?? "").slice(0, 1000), ts: now() });
      return NextResponse.json({ ok: true });
    }

    if (!me) {
      me = {
        id: userId, gender: "male", pref: "anyone", status: "idle",
        chatId: null, partnerId: null, lastSeen: now(), waitSince: null,
        expandAnyone: false, typingUntil: 0, blocked: [], strikes: 0,
        bannedUntil: 0, lastEndedChatId: null, lastEndReason: null,
      };
    }
    const prevSeen = me.lastSeen;
    me.lastSeen = now();
    const presenceFresh = action === "poll" && now() - prevSeen < 6000;

    if (me.bannedUntil > now() && action !== "poll") {
      await saveUser(me);
      return NextResponse.json({ ...(await stateFor(me)), banned: true });
    }

    switch (action) {
      case "join": {
        if (me.status === "chatting") await endChat(me, "next");
        me.gender = (body.gender === "female" ? "female" : "male") as Gender;
        me.pref = "anyone" as Pref;
        me.expandAnyone = false;
        me.status = "waiting";
        me.waitSince = now();
        me.lastEndReason = null;
        await saveUser(me);
        await tryMatch(me);
        break;
      }
      case "expand": {
        me.expandAnyone = true;
        if (me.status === "waiting") await tryMatch(me);
        break;
      }
      case "cancelWait": {
        if (me.status === "waiting") { me.status = "idle"; me.waitSince = null; }
        break;
      }
      case "send": {
        if (me.status !== "chatting" || !me.chatId) break;
        const chat = await getChat(me.chatId);
        if (!chat || chat.ended) break;
        const clientId = String(body.clientId ?? uid());
        if (chat.messages.some((m) => m.clientId === clientId)) break; // retry after network drop
        const myCount = chat.messages.filter((m) => m.from === me!.id).length;
        const partnerCount = chat.messages.length - myCount;
        const f = filterMessage(String(body.text ?? ""), myCount >= 10 && partnerCount >= 10);
        if (!f.text.trim()) break;
        if (chat.messages.length >= 1000) break;
        if (f.violation) {
          me.strikes += 1;
          if (me.strikes >= 8) me.bannedUntil = now() + 30 * 86400_000;
          else if (me.strikes >= 5) me.bannedUntil = now() + 7 * 86400_000;
          else if (me.strikes >= 3) me.bannedUntil = now() + 3 * 86400_000;
        }
        chat.messages.push({
          id: uid(), clientId, from: me.id, text: f.text, ts: now(),
          seen: false, blurred: f.blurred, linkWarning: f.linkWarning,
          reaction: null,
          replyTo: body.replyTo
            ? { id: String(body.replyTo.id).slice(0, 64), text: String(body.replyTo.text).slice(0, 140), mine: Boolean(body.replyTo.mine) }
            : null,
        });
        me.typingUntil = 0;
        await saveChat(chat);
        break;
      }
      case "typing": {
        me.typingUntil = now() + 4000;
        break;
      }
      case "react": {
        if (!me.chatId) break;
        const chat = await getChat(me.chatId);
        const msg = chat?.messages.find((m) => m.id === body.messageId);
        if (chat && msg) { msg.reaction = String(body.reaction ?? "").slice(0, 4) || null; await saveChat(chat); }
        break;
      }
      case "friend": {
        if (!me.chatId) break;
        const chat = await getChat(me.chatId);
        if (chat && !chat.ended) {
          chat.friendRequests[me.id] = true;
          if (me.partnerId && chat.friendRequests[me.partnerId]) chat.friends = true;
          await saveChat(chat);
        }
        break;
      }
      case "next": {
        await endChat(me, "next");
        me.status = "waiting"; me.waitSince = now(); me.expandAnyone = false;
        await saveUser(me);
        await tryMatch(me);
        break;
      }
      case "end": {
        await endChat(me, "ended");
        break;
      }
      case "block": {
        if (me.partnerId && !me.blocked.includes(me.partnerId)) me.blocked.push(me.partnerId);
        await endChat(me, "blocked");
        break;
      }
      case "report": {
        const chat = me.chatId ? await getChat(me.chatId) : null;
        await addReport({
          reporter: me.id, reported: me.partnerId, reason: String(body.reason ?? "other"),
          chatId: me.chatId, messages: chat?.messages.slice(-100) ?? [], ts: now(),
        });
        if (me.partnerId && !me.blocked.includes(me.partnerId)) me.blocked.push(me.partnerId);
        await endChat(me, "reported");
        break;
      }
      case "poll":
      default: {
        // Mark partner messages as seen.
        if (me.chatId) {
          const chat = await getChat(me.chatId);
          if (chat && !chat.ended) {
            let changed = false;
            for (const m of chat.messages) if (m.from !== me.id && !m.seen) { m.seen = true; changed = true; }
            if (changed) await saveChat(chat);
          }
        }
        // Partner vanished for longer than the network grace period.
        if (me.status === "chatting" && me.partnerId) {
          const partner = await getUser(me.partnerId);
          if (!partner || now() - partner.lastSeen > NETWORK_GRACE_MS) {
            await endChat(me, "disconnected");
          }
        }
        // Keep trying to match while waiting (partner may have just arrived).
        if (me.status === "waiting") {
          await withLock(async () => {
            const fresh = await getUser(me!.id);
            if (fresh && fresh.status === "waiting") {
              fresh.lastSeen = now();
              await saveUser(fresh);
              if (await tryMatch(fresh)) Object.assign(me!, fresh);
            } else if (fresh) Object.assign(me!, fresh);
          });
        }
        break;
      }
    }

    if (!presenceFresh) await saveUser(me);
    return NextResponse.json(await stateFor(me));
  };

  // Only matching and same-chat writes are serialized; polls run in parallel.
  if (action === "join" || action === "next" || action === "expand") return withLock(run);
  if (["send", "react", "friend", "end", "block", "report"].includes(action)) {
    const peek = await getUser(userId);
    if (peek?.chatId) return withKeyLock(`chat:${peek.chatId}`, run);
  }
  return run();
}
