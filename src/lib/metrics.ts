import type { ParsedMessage } from "./parser";
import type {
  ActivityRhythm,
  BookendMessage,
  ChatMetrics,
  ConversationStarters,
  LongestMessageEntry,
  NicknameEntry,
} from "./types";

/**
 * Quantitative chat metrics. Pure functions over already-filtered messages
 * (system alerts and media placeholders are removed by the parser before this runs).
 */

const MS_PER_HOUR = 3_600_000;
const MS_PER_DAY = 86_400_000;

/** Silence that separates one conversation from the next ("מי פותח את השיחה"). */
export const CONVERSATION_SILENCE_HOURS = 6;
/** Messages sent from this hour onward count as late night. */
export const LATE_NIGHT_START_HOUR = 22;
const BOOKEND_COUNT = 4;

/**
 * Vocative / slang terms of address ("איך אתם קוראים זה לזה"). Matched as whole words only, so
 * "אחי" does not match "אחיו", and stretched spellings ("אחייייי", "מאמיייי") count too.
 * Bare "חיים", "יפה" and "אחות" are deliberately absent: a first name, an adjective and a noun.
 */
const NICKNAME_TERMS = [
  "חיים שלי",
  "יפה שלי",
  "אחי שלי",
  "אחותי",
  "אחי",
  "מאמי",
  "מותק",
  "מתוק",
  "מתוקה",
  "גבר",
  "גברת",
  "נשמה",
  "נשמה שלי",
  "אהובי",
  "אהובתי",
  "אהבה שלי",
  "כפרה",
  "בובה",
  "יקירי",
  "יקירתי",
  "חמוד",
  "חמודה",
  "מלכה",
  "מלך",
  "אמלה",
];

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function termPattern(term: string): string {
  // Allow flexible spacing and a stretched final letter: "מאמי" -> "מאמיי+" ... "מאמי+".
  const words = term.split(/\s+/).map(escapeRegExp);
  const last = words.length - 1;
  words[last] = `${words[last]}+`;
  return words.join("\\s+");
}

// Longest terms first so "חיים שלי" wins over any shorter overlapping term.
const NICKNAME_ORDER = [...NICKNAME_TERMS].sort((a, b) => b.length - a.length);
const NICKNAME_RE = new RegExp(
  `(?<![\\p{L}\\p{N}])(${NICKNAME_ORDER.map(termPattern).join("|")})(?![\\p{L}\\p{N}])`,
  "gu"
);

const NICKNAME_MATCHERS = NICKNAME_ORDER.map((term) => ({
  term,
  re: new RegExp(`^${termPattern(term)}$`, "u"),
}));

/** Collapse stretched letters back to the canonical term ("מאמיייי" -> "מאמי"). */
function canonicalNickname(matched: string): string {
  const spaced = matched.replace(/\s+/g, " ").trim();
  return NICKNAME_MATCHERS.find(({ re }) => re.test(spaced))?.term ?? spaced;
}

function pct(part: number, total: number): number {
  return total > 0 ? Math.round((part / total) * 1000) / 10 : 0;
}

function pad(n: number): string {
  return String(n).padStart(2, "0");
}

function formatDate(ts: number): string {
  const d = new Date(ts);
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
}

function formatDateTime(ts: number): string {
  const d = new Date(ts);
  return `${formatDate(ts)} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`;
}

function wordCount(text: string): number {
  return text.split(/\s+/).filter(Boolean).length;
}

function bookend(m: ParsedMessage): BookendMessage {
  return {
    sender: m.sender,
    text: m.text,
    time: m.time,
    date: m.timestamp === null ? null : formatDate(m.timestamp),
  };
}

function computeConversationStarters(
  messages: ParsedMessage[],
  names: string[]
): ConversationStarters {
  const starts: Record<string, number> = Object.fromEntries(names.map((n) => [n, 0]));
  let total = 0;
  for (let i = 1; i < messages.length; i++) {
    const prev = messages[i - 1].timestamp;
    const cur = messages[i].timestamp;
    if (prev === null || cur === null) continue;
    if (cur - prev >= CONVERSATION_SILENCE_HOURS * MS_PER_HOUR) {
      starts[messages[i].sender]++;
      total++;
    }
  }
  return {
    silenceThresholdHours: CONVERSATION_SILENCE_HOURS,
    totalStarts: total,
    byParticipant: names.map((name) => ({
      name,
      starts: starts[name],
      percentage: pct(starts[name], total),
    })),
  };
}

function computeNicknames(messages: ParsedMessage[], names: string[]): NicknameEntry[] {
  const perPerson: Record<string, Map<string, number>> = Object.fromEntries(
    names.map((n) => [n, new Map<string, number>()])
  );
  for (const m of messages) {
    // Links and the redacted-phone placeholder can't contain a nickname.
    const text = m.text.replace(/https?:\/\/\S+/g, " ").replace(/\[מספר\]/g, " ");
    for (const match of text.matchAll(NICKNAME_RE)) {
      const term = canonicalNickname(match[1]);
      const counts = perPerson[m.sender];
      counts.set(term, (counts.get(term) ?? 0) + 1);
    }
  }
  return names.map((name) => {
    let best: string | null = null;
    let bestCount = 0;
    for (const [term, count] of perPerson[name]) {
      if (count > bestCount) {
        best = term;
        bestCount = count;
      }
    }
    return { name, nickname: best, count: bestCount };
  });
}

function computeActivityRhythm(dated: ParsedMessage[]): ActivityRhythm | null {
  if (dated.length === 0) return null;

  const hourly = new Array<number>(24).fill(0);
  const perDay = new Map<number, number>(); // day number -> messages
  for (const m of dated) {
    const ts = m.timestamp as number;
    hourly[new Date(ts).getUTCHours()]++;
    const day = Math.floor(ts / MS_PER_DAY);
    perDay.set(day, (perDay.get(day) ?? 0) + 1);
  }

  // Peak day (ties: earliest).
  let peakDay: ActivityRhythm["peakDay"] = null;
  const sortedDays = [...perDay.keys()].sort((a, b) => a - b);
  for (const day of sortedDays) {
    const count = perDay.get(day) as number;
    if (!peakDay || count > peakDay.messages) {
      peakDay = { date: formatDate(day * MS_PER_DAY), messages: count };
    }
  }

  // Longest silence between two consecutive messages (ties: earliest).
  let longestSilence: ActivityRhythm["longestSilence"] = null;
  let bestGap = -1;
  for (let i = 1; i < dated.length; i++) {
    const from = dated[i - 1].timestamp as number;
    const to = dated[i].timestamp as number;
    const gap = to - from;
    if (gap > bestGap) {
      bestGap = gap;
      longestSilence = {
        days: Math.floor(gap / MS_PER_DAY),
        hours: Math.floor(gap / MS_PER_HOUR),
        from: formatDateTime(from),
        to: formatDateTime(to),
      };
    }
  }

  // Longest run of consecutive calendar days with at least one message (ties: earliest).
  let longestStreak: ActivityRhythm["longestStreak"] = null;
  let runStart = sortedDays[0];
  let runLength = 1;
  const closeRun = (startDay: number, length: number) => {
    if (!longestStreak || length > longestStreak.days) {
      longestStreak = {
        days: length,
        startDate: formatDate(startDay * MS_PER_DAY),
        endDate: formatDate((startDay + length - 1) * MS_PER_DAY),
      };
    }
  };
  for (let i = 1; i < sortedDays.length; i++) {
    if (sortedDays[i] === sortedDays[i - 1] + 1) {
      runLength++;
    } else {
      closeRun(runStart, runLength);
      runStart = sortedDays[i];
      runLength = 1;
    }
  }
  closeRun(runStart, runLength);

  let peakHour: ActivityRhythm["peakHour"] = null;
  hourly.forEach((messages, hour) => {
    if (messages > 0 && (!peakHour || messages > peakHour.messages)) {
      peakHour = { hour, messages };
    }
  });

  const lateNight = hourly.slice(LATE_NIGHT_START_HOUR).reduce((a, b) => a + b, 0);

  return {
    peakDay,
    longestSilence,
    longestStreak,
    hourly,
    hourlyPercentages: hourly.map((n) => pct(n, dated.length)),
    lateNightPercentage: pct(lateNight, dated.length),
    lateNightStartHour: LATE_NIGHT_START_HOUR,
    peakHour,
  };
}

function computeLongestMessages(messages: ParsedMessage[], names: string[]): LongestMessageEntry[] {
  const best: Record<string, ParsedMessage | undefined> = {};
  const bestWords: Record<string, number> = {};
  for (const m of messages) {
    const words = wordCount(m.rawText);
    // Strictly greater: on a tie the earlier message wins.
    if (words > (bestWords[m.sender] ?? 0)) {
      best[m.sender] = m;
      bestWords[m.sender] = words;
    }
  }
  return names.flatMap((name): LongestMessageEntry[] => {
    const m = best[name];
    if (!m) return [];
    return [
      {
        name,
        text: m.rawText,
        wordCount: bestWords[name],
        date: m.timestamp === null ? null : formatDate(m.timestamp),
      },
    ];
  });
}

export function computeChatMetrics(messages: ParsedMessage[]): ChatMetrics {
  // Participants ordered by message count, most active first.
  const counts = new Map<string, number>();
  for (const m of messages) counts.set(m.sender, (counts.get(m.sender) ?? 0) + 1);
  const names = [...counts.keys()].sort((a, b) => (counts.get(b) as number) - (counts.get(a) as number));

  const dated = messages.filter((m) => m.timestamp !== null);

  return {
    participantBreakdown: names.map((name) => ({
      name,
      messages: counts.get(name) as number,
      percentage: pct(counts.get(name) as number, messages.length),
    })),
    conversationStarters: computeConversationStarters(messages, names),
    nicknames: computeNicknames(messages, names),
    activityRhythm: computeActivityRhythm(dated),
    longestMessages: computeLongestMessages(messages, names),
    timeline: {
      first: messages.slice(0, BOOKEND_COUNT).map(bookend),
      last: messages.slice(-BOOKEND_COUNT).map(bookend),
    },
  };
}
