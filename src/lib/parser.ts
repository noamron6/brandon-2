import type { ChatMetrics, ParticipantStat } from "./types";
import { computeChatMetrics } from "./metrics";

export interface ParsedMessage {
  /** Raw timestamp string exactly as it appears in the export. */
  time: string;
  /**
   * Parsed wall-clock time in ms (the chat's local date/time read as UTC, so day and
   * hour arithmetic is exact and DST-free). null when the export has no parsable date.
   */
  timestamp: number | null;
  sender: string;
  /** Message text with line breaks flattened to spaces (what the AI prompt uses). */
  text: string;
  /** Message text with its original line breaks. */
  rawText: string;
}

export interface DramaSpike {
  timeWindow: string;
  messageCount: number;
  sampleQuotes: Array<{ sender: string; text: string }>;
}

export interface ParsedChatAnalysis {
  totalMessages: number;
  participants: ParticipantStat[];
  messages: ParsedMessage[];
  spikes: DramaSpike[];
  candidateSlang: string[];
  cleanTranscriptForAI: string;
  metrics: ChatMetrics;
}

const COMMON_STOP_WORDS = new Set([
  "של", "את", "זה", "עם", "על", "לא", "כן", "מה", "איך", "כי", "אם", "אז", "גם",
  "היה", "הוא", "היא", "הם", "אנחנו", "טוב", "בסדר", "יש", "אין", "לי", "לך", "לו",
  "לה", "לנו", "לכם", "להם", "אני", "אתה", "את", "הזה", "הזאת", "האלה", "שלי",
  "שלך", "שלו", "שלה", "שלנו", "פה", "שם", "כבר", "עוד", "רק", "כל", "יותר", "אחרי",
  "לפני", "עכשיו", "אולי", "ממש", "מאוד", "יאללה", "סבבה", "הכי", "כמו", "אבל", "או",
  "media", "omitted", "image", "sticker", "audio", "video", "ללא", "מדיה", "הושמטה",
]);

const SYSTEM_MESSAGE_PATTERNS = [
  /ההודעות והשיחות מוצפנות מקצה לקצה/i,
  /מוצפנות מקצה לקצה/i,
  /Messages and calls are end-to-end encrypted/i,
  /end-to-end encrypted/i,
  /מדיה לא נכללה/i, // also covers "<המדיה לא נכללה>"
  /מדיה הושמטה/i,
  /<Media omitted>/i,
  /<מדיה הושמטה>/i,
  // Other media placeholders: "התמונה הושמטה", "הסרטון הושמט", "image omitted", "sticker omitted"...
  // Anchored to a short whole message so a real sentence that mentions "omitted" is kept.
  /^<?ה?(?:תמונה|סרטון|אודיו|מדבקה|גיף|gif|מסמך|קובץ|הקלטה|הודעה קולית|איש קשר|כרטיס איש קשר|מיקום)\s+הושמט[הו]?>?$/i,
  /^<?(?:image|video|audio|sticker|gif|document|contact card|media)\s+omitted>?$/i,
  // iOS attachments: "<מצורף: 0001-PHOTO.jpg>", "<attached: ...>", "IMG-2024.jpg (קובץ מצורף)"
  /^<(?:מצורף|attached):.*>$/i,
  /\((?:קובץ מצורף|file attached)\)\s*$/i,
  // Call logs - whole message only, so "נדבר בשיחה קולית מחר" stays a real message
  /^(?:שיחה קולית|שיחת וידאו)(?:\s+שהוחמצה)?(?:\s*,?\s*\d.*)?$/,
  /^(?:Missed )?(?:voice|video) call(?:,.*)?$/i,
  // French, Spanish, Portuguese and German exports
  /chiffrés de bout en bout|cifrad[oa]s? de extremo a extremo|criptografia de ponta a ponta|Ende-zu-Ende[- ]verschlüsselt/i,
  /^<(?:Médias omis|Multimedia omitido|Mídia oculta|Arquivo de mídia oculto|Ficheiro não revelado|Medien ausgeschlossen|Medien weggelassen)>$/i,
  /^(?:Ce message a été supprimé|Vous avez supprimé ce message|Se eliminó este mensaje|Eliminaste este mensaje|Mensagem apagada|Você apagou essa mensagem|Diese Nachricht wurde gelöscht|Du hast diese Nachricht gelöscht)\.?$/i,
  // Deleted messages
  /הודעה זו נמחקה/i,
  /ההודעה הזו נמחקה/i,
  /This message was deleted/i,
  /You deleted this message/i,
  // Security-code notices, not any message that mentions a code
  /קוד האבטחה של .* השתנה/i,
  /security code with .* changed/i,
  // Group logs
  /נוספ.*לקבוצה/i,
  /עזב.*את הקבוצה/i,
  /הסיר.*את/i,
  /שינה.*את נושא/i,
  /שינה.*את תמונת/i,
  /יצר.*את הקבוצה/i,
  /^\S+(?:\s\S+){0,3}\s(?:הצטרף|הצטרפה|הצטרפו|יצא|יצאה|הוסר|הוסרה)$/,
  /(?:נוצרה|נוצר) על ידי\s/,
];

/**
 * A WhatsApp group log can be exported as "date - Dani added Sara: ..." (a colon inside a
 * group name), which looks like a message from a sender called "Dani added Sara".
 * Real display names never contain a word-separated group-event verb.
 */
const GROUP_EVENT_SENDER_PATTERNS = [
  /\S\s+(?:added|removed|left|joined|created group|changed (?:the )?(?:subject|group|this group|their phone number))(?:\s|$)/i,
  /\S\s+(?:נוספ[הו]?|הוסיף|הוסיפה|הסיר|הסירה|הצטרף|הצטרפה|הצטרפו|יצא|יצאה|עזב|עזבה|שינה|שינתה|יצר|יצרה)(?:\s|$)/,
  /(?:נוצרה|נוצר) על ידי\s/,
];

export function isSystemOrGarbageMessage(text: string): boolean {
  const clean = text.trim();
  if (clean.length < 2) return true;
  return SYSTEM_MESSAGE_PATTERNS.some((pattern) => pattern.test(clean));
}

function isGroupEventSender(sender: string): boolean {
  return GROUP_EVENT_SENDER_PATTERNS.some((pattern) => pattern.test(sender));
}

// ─────────────────────────────────────────────
// Timestamps
// ─────────────────────────────────────────────

// Invisible direction marks (iOS exports start every line with U+200E) and narrow no-break spaces.
const INVISIBLE_CHARS = /[‎‏‪-‮⁦-⁩﻿]/g;

const TIMESTAMP_RE =
  /^(\d{1,2})[./\-](\d{1,2})[./\-](\d{2,4})[,\s]+(\d{1,2}):(\d{2})(?::(\d{2}))?\s*([AP]M)?$/i;

type DateOrder = "dmy" | "mdy";

/** Israeli exports are day-first; switch to month-first only when the file proves it. */
function detectDateOrder(rawTimes: string[]): DateOrder {
  let firstOver12 = false;
  let secondOver12 = false;
  for (const raw of rawTimes) {
    const m = raw.match(TIMESTAMP_RE);
    if (!m) continue;
    if (Number(m[1]) > 12) firstOver12 = true;
    if (Number(m[2]) > 12) secondOver12 = true;
  }
  return secondOver12 && !firstOver12 ? "mdy" : "dmy";
}

function parseTimestamp(raw: string, order: DateOrder): number | null {
  const m = raw.match(TIMESTAMP_RE);
  if (!m) return null;

  const a = Number(m[1]);
  const b = Number(m[2]);
  let year = Number(m[3]);
  if (m[3].length <= 2) year += 2000;
  const day = order === "dmy" ? a : b;
  const month = order === "dmy" ? b : a;

  let hour = Number(m[4]);
  const minute = Number(m[5]);
  const second = m[6] ? Number(m[6]) : 0;
  const meridiem = m[7]?.toUpperCase();
  if (meridiem === "PM" && hour < 12) hour += 12;
  if (meridiem === "AM" && hour === 12) hour = 0;

  if (month < 1 || month > 12 || day < 1 || day > 31 || hour > 23 || minute > 59 || second > 59) {
    return null;
  }
  const ts = Date.UTC(year, month - 1, day, hour, minute, second);
  // Reject rolled-over dates such as 31/02.
  const check = new Date(ts);
  if (check.getUTCMonth() !== month - 1 || check.getUTCDate() !== day) return null;
  return ts;
}

/**
 * Extracts participant messages and metadata from WhatsApp and standard chat exports
 */
export function parseChatHistory(
  rawText: string,
  nameMapping?: Record<string, string>,
  userParticipant?: string
): ParsedChatAnalysis {
  const lines = rawText.split(/\r?\n/);
  const parsedMessages: ParsedMessage[] = [];

  // Common WhatsApp regex patterns:
  // 1. [12/10/24, 18:30:15] Dani: Hello
  // 2. 12/10/24, 18:30 - Dani: Hello
  // 3. 12.10.2024, 18:30 - Dani: Hello
  const pattern1 = /^\[?(\d{1,2}[./\-]\d{1,2}[./\-]\d{2,4}[,\s]+\d{1,2}:\d{2}(?::\d{2})?(?:\s*[AP]M)?)\]?\s*(?:-|–)?\s*([^:]+):\s*(.*)$/i;
  // A timestamped line with no "Sender:" part is a WhatsApp system event (encryption notice,
  // member added/left, subject changed...). Real messages always carry a sender.
  const systemHeaderPattern = /^\[?\d{1,2}[./\-]\d{1,2}[./\-]\d{2,4}[,\s]+\d{1,2}:\d{2}(?::\d{2})?(?:\s*[AP]M)?\]?(?:\s|$)/i;

  let currentMsg = null as ParsedMessage | null;

  const flush = () => {
    if (currentMsg && !isSystemOrGarbageMessage(currentMsg.text)) {
      parsedMessages.push(currentMsg);
    }
    currentMsg = null;
  };

  for (const line of lines) {
    const trimmed = line.replace(INVISIBLE_CHARS, "").replace(/[\u202f\u00a0]/g, " ").trim();
    if (!trimmed) continue;

    const match = trimmed.match(pattern1);
    if (match) {
      flush();
      let sender = match[2].trim();
      if (isGroupEventSender(sender)) {
        // "date - Dani added Sara: ..." style group log; not a message.
        continue;
      }
      // Apply name mapping if provided
      if (nameMapping && nameMapping[sender]) {
        sender = nameMapping[sender];
      }

      const text = match[3].trim();
      currentMsg = {
        time: match[1].trim(),
        timestamp: null, // resolved below once the file's date order is known
        sender,
        text,
        rawText: text,
      };
    } else if (systemHeaderPattern.test(trimmed)) {
      // Close the open message so the system line is not glued onto it.
      flush();
    } else if (currentMsg) {
      // Continuation line of previous message
      currentMsg.text += " " + trimmed;
      currentMsg.rawText += "\n" + trimmed;
    }
  }

  flush();

  // Resolve timestamps now that the whole file can vote on day-first vs month-first.
  const dateOrder = detectDateOrder(parsedMessages.map((m) => m.time));
  for (const msg of parsedMessages) {
    msg.timestamp = parseTimestamp(msg.time, dateOrder);
  }

  // Fallback if formatting didn't match standard WhatsApp headers
  if (parsedMessages.length === 0) {
    // Attempt simple "Name: text"
    for (const line of lines) {
      const clean = line.replace(INVISIBLE_CHARS, "").trim();
      if (systemHeaderPattern.test(clean)) continue; // a timestamp is not a sender name
      const idx = clean.indexOf(":");
      if (idx > 0 && idx < 30) {
        let sender = clean.slice(0, idx).trim();
        if (nameMapping && nameMapping[sender]) {
          sender = nameMapping[sender];
        }
        const text = clean.slice(idx + 1).trim();
        if (!isSystemOrGarbageMessage(text)) {
          parsedMessages.push({
            time: "",
            timestamp: null,
            sender,
            text,
            rawText: text,
          });
        }
      }
    }
  }

  const totalMessages = parsedMessages.length;

  // 1. Participant count & distribution
  const counts: Record<string, { count: number; words: number }> = {};
  for (const msg of parsedMessages) {
    if (!counts[msg.sender]) {
      counts[msg.sender] = { count: 0, words: 0 };
    }
    counts[msg.sender].count++;
    counts[msg.sender].words += msg.text.split(/\s+/).length;
  }

  const participants: ParticipantStat[] = Object.entries(counts)
    .map(([name, data]) => ({
      name,
      count: data.count,
      words: data.words,
      percentage: totalMessages > 0 ? Math.round((data.count / totalMessages) * 100) : 0,
      isUser: userParticipant ? name === userParticipant : false,
    }))
    .sort((a, b) => b.count - a.count);

  // 2. Candidate slang & internal group words extraction (PRD Section 5.1)
  const wordFrequencies: Record<string, number> = {};
  for (const msg of parsedMessages) {
    // Filter out URLs, media tags, numbers
    const cleanText = msg.text
      .replace(/https?:\/\/\S+/g, "")
      .replace(/\[מספר\]/g, "")
      .replace(/[0-9]+/g, "")
      .replace(/[.,/#!$%^&*;:{}=\-_`~()?"'״׳]/g, " ");

    const words = cleanText.split(/\s+/);
    for (const w of words) {
      const lower = w.trim();
      if (
        lower.length >= 3 &&
        lower.length <= 16 &&
        !COMMON_STOP_WORDS.has(lower) &&
        !/^[a-zA-Z]+$/.test(lower) // Keep Hebrew or slang
      ) {
        wordFrequencies[lower] = (wordFrequencies[lower] || 0) + 1;
      }
    }
  }

  // Top candidate slang repeated >= 2 times
  const candidateSlang = Object.entries(wordFrequencies)
    .filter(([word, freq]) => freq >= 2 && !word.startsWith("חחח"))
    .sort((a, b) => b[1] - a[1])
    .slice(0, 10)
    .map(([word]) => word);

  // 3. Drama Spike Detection (Burst of messages in short sequence)
  const spikes: DramaSpike[] = [];
  if (parsedMessages.length >= 8) {
    const windowSize = 10;
    let maxClusterStart = 0;
    let maxClusterDensity = 0;

    for (let i = 0; i < parsedMessages.length - windowSize; i += 5) {
      const slice = parsedMessages.slice(i, i + windowSize);
      // Density: shorter text with high message frequency
      const density = slice.length;
      if (density > maxClusterDensity) {
        maxClusterDensity = density;
        maxClusterStart = i;
      }
    }

    const spikeSlice = parsedMessages.slice(maxClusterStart, maxClusterStart + 6);
    spikes.push({
      timeWindow: spikeSlice[0]?.time || "",
      messageCount: spikeSlice.length,
      sampleQuotes: spikeSlice.map((m) => ({ sender: m.sender, text: m.text })),
    });
  }

  // 4. Compact clean transcript for AI prompt (up to 120,000 chars)
  const transcriptLines = parsedMessages
    .slice(-800) // Focus on recent and climax messages
    .map((m) => `${m.sender}: ${m.text}`);
  const cleanTranscriptForAI = transcriptLines.join("\n").slice(-120000);

  return {
    totalMessages,
    participants,
    messages: parsedMessages,
    spikes,
    candidateSlang,
    cleanTranscriptForAI,
    metrics: computeChatMetrics(parsedMessages),
  };
}
