# StrangersDIU

Anonymous 1-to-1 text chat made mainly for Daffodil International University (DIU)
students. No login, no name, no photo. Unofficial student project.

## What's inside (initial version)

- Landing page with live online count, StrangersDIU logo lockup with Lucide icons and SVG favicon, dark/light mode
- Rules screen: **I am Male/Female** only — no partner choice, matching is random
  (a partner choice would break the queue at a 9:1 boy-to-girl ratio)
- Gender stays hidden while the conversation starts, then is revealed to both
  sides after 10 messages in total (at least 3 from each side)
- Phone-first, super responsive chat: big tap targets, keyboard-safe composer,
  DIU icebreaker suggestions
- **Network-drop protection:** unstable network does not disconnect the chat.
  You see "Network issue — wait, reconnecting…", outgoing messages queue and send
  automatically, and your partner sees you are reconnecting (2-minute grace period)
- Typing indicator, sent/seen, long-press for Facebook-style reactions
  (Like/Love/Care/Haha/Wow/Sad/Angry), swipe-to-reply (right on a stranger's
  message, left on your own)
- Fun games button in the composer: Would You Rather (DIU edition), Truth,
  This or That, 2 Truths 1 Lie — plus a daily campus question on the home page
- One single agreement checkbox on the rules screen
- Next (tap twice to confirm), End, Save chat (24h, this device), Add friend
  after 10+10 messages, Block, Report (incl. fake gender)
- Safety filter: phone numbers and contact apps hidden, social handles hidden
  until 10+10 messages, rude words masked + blurred, links as plain text with
  warning, strikes leading to temporary bans
- Help, Safety, Terms, Privacy, Updates and Feedback sheets

## Run locally

```bash
npm install
npm run dev
```

Open http://localhost:3000 in two browsers (or one normal + one incognito)
to test matching with yourself.

## Deploy on Vercel

1. Push this folder to a GitHub repo.
2. In Vercel: **Add New → Project**, import the repo, keep the default
   Next.js settings, and deploy. No build settings need changing.
3. **Before sharing publicly**, add shared storage so chats survive across
   Vercel's server instances:
   - Create a free Redis database at https://upstash.com
   - In Vercel → Project → Settings → Environment Variables, add
     `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN`
   - Redeploy.

Without Redis the app uses in-memory storage: fine for a small demo, but chat
state can be lost when Vercel starts a new instance.

## Planned updates

- Cloudflare Turnstile bot check (replace the human checkbox)
- Chat again with friends from the Friends sheet
- Admin view for reports
- Department/semester soft matching, if students want it
