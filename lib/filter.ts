// Safety filter: runs on the server before a message is delivered.
// - Phone numbers and messaging-app contact details are always hidden.
// - Social handles stay hidden until both sides have sent 10 messages.
// - Rude words are masked and the message is blurred for the receiver.
// - Links are delivered as plain text with a warning (client never makes them clickable).

const RUDE = [
  "fuck", "bitch", "bastard", "asshole", "dick", "pussy", "whore", "slut",
  "bal", "baal", "choda", "chod", "magi", "kutta", "kutti", "shala", "shali",
  "harami", "bokachoda", "madarchod", "bainchod", "khanki", "randi",
];

export interface FilterResult {
  text: string;
  blurred: boolean;
  linkWarning: boolean;
  violation: boolean; // counts toward strikes
}

export function filterMessage(raw: string, bothSentTen: boolean): FilterResult {
  let text = raw.slice(0, 1000);
  let violation = false;
  let blurred = false;

  // Links: keep as text, flag for warning.
  const linkWarning = /(https?:\/\/|www\.)\S+/i.test(text);

  // Phone numbers (Bangladeshi and generic long digit runs, with separators).
  const phoneRe = /(\+?880|0)?1[3-9][\s-]?\d{4}[\s-]?\d{4}|\d[\d\s-]{8,}\d/g;
  if (phoneRe.test(text)) {
    text = text.replace(phoneRe, "[number hidden]");
    violation = true;
  }

  // Messaging apps + contact intent.
  const contactRe = /\b(whatsapp|whats app|telegram|imo|signal|viber|messenger)\b/gi;
  if (contactRe.test(text) && !bothSentTen) {
    text = text.replace(contactRe, "[hidden]");
    violation = true;
  }

  // Social handles / profile mentions before 10+10 messages.
  if (!bothSentTen) {
    const socialRe = /\b(facebook|instagram|insta|snapchat|snap|tiktok|discord|fb\.com|ig)\b\s*[:@]?\s*\S*/gi;
    if (socialRe.test(text)) {
      text = text.replace(socialRe, "[hidden until you both chat more]");
      violation = true;
    }
    text = text.replace(/@[a-zA-Z0-9_.]{3,}/g, "[hidden]");
  }

  // Rude words: mask + blur.
  for (const w of RUDE) {
    const re = new RegExp(`\\b${w}\\w*\\b`, "gi");
    if (re.test(text)) {
      text = text.replace(re, "***");
      blurred = true;
      violation = true;
    }
  }

  return { text, blurred, linkWarning, violation };
}
