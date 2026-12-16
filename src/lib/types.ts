export type ChatContext = "couple" | "friends" | "best_friends" | "family";
export type ChatPlatform = "whatsapp" | "imessage" | "telegram" | "other";

export interface ParticipantStat {
  name: string;
  count: number;
  percentage: number;
  words?: number;
  isUser?: boolean;
}

// ─────────────────────────────────────────────
// QUANTITATIVE CHAT METRICS (computed by the parser, no AI involved)
// Dates are "YYYY-MM-DD", date-times are "YYYY-MM-DD HH:mm" (chat wall-clock).
// ─────────────────────────────────────────────

export interface ParticipantBreakdownEntry {
  name: string;
  messages: number;
  /** Share of all real messages, one decimal place (shares sum to ~100). */
  percentage: number;
}

export interface ConversationStarterEntry {
  name: string;
  starts: number;
  /** Share of all conversation starts, one decimal place. */
  percentage: number;
}

export interface ConversationStarters {
  /** A conversation starts with a message sent after at least this many hours of silence. */
  silenceThresholdHours: number;
  totalStarts: number;
  byParticipant: ConversationStarterEntry[];
}

export interface NicknameEntry {
  name: string;
  /** Most frequent vocative/slang term this person used, or null if they used none. */
  nickname: string | null;
  count: number;
}

export interface ActivityRhythm {
  /** "יום השיא" */
  peakDay: { date: string; messages: number } | null;
  /** "השתיקה הארוכה ביותר" - biggest gap between two consecutive messages. */
  longestSilence: { days: number; hours: number; from: string; to: string } | null;
  /** "רצף ימים" - most consecutive calendar days with at least one message. */
  longestStreak: { days: number; startDate: string; endDate: string } | null;
  /** Message count per hour of day, index 0-23. */
  hourly: number[];
  /** Same as `hourly`, as a percentage of all dated messages (one decimal). */
  hourlyPercentages: number[];
  /** Percentage of messages sent from lateNightStartHour:00 onward (one decimal). */
  lateNightPercentage: number;
  lateNightStartHour: number;
  peakHour: { hour: number; messages: number } | null;
}

export interface LongestMessageEntry {
  name: string;
  /** Exact message text, line breaks preserved. */
  text: string;
  wordCount: number;
  date: string | null;
}

export interface BookendMessage {
  sender: string;
  text: string;
  /** Raw timestamp string as it appears in the export. */
  time: string;
  date: string | null;
}

export interface ChatMetrics {
  participantBreakdown: ParticipantBreakdownEntry[];
  conversationStarters: ConversationStarters;
  nicknames: NicknameEntry[];
  /** null when the export has no parsable timestamps. */
  activityRhythm: ActivityRhythm | null;
  longestMessages: LongestMessageEntry[];
  timeline: {
    /** "הכול התחיל כאן" - first 4 real messages. */
    first: BookendMessage[];
    /** "ובינתיים, זה נגמר כאן" - last 4 real messages. */
    last: BookendMessage[];
  };
}

// ─────────────────────────────────────────────
// UNIFIED CHAT ROAST REPORT (free + premium)
// ─────────────────────────────────────────────

export interface AnalysisMetadata {
  inferred_relationship: string;
  grammar_used: string;
}

export interface ProofQuote {
  sender: string;
  context: string;
  text: string;
}

export interface DynamicAnalysis {
  section_title: string;
  intro_text: string;
  proof_quotes: ProofQuote[];
  punchline_text: string;
}

export interface UserRoastProfile {
  user_name: string;
  roast_title: string;
  psychological_analysis: string;
}

export interface StatsRoasts {
  talk_ratio_roast: string;
  rhythm_roast: string;
  longest_message_roast: string;
}

export interface FreeContent {
  headline: string;
  opening_intro: string;
  dynamic_analysis: DynamicAnalysis;
  primary_user_profile: UserRoastProfile;
}

export interface EvidenceQuote {
  sender: string;
  text: string;
}

export interface ToxicTrait {
  trait_name: string;
  explanation: string;
  /** Absent on reports generated before the expanded schema. */
  evidence_quote?: EvidenceQuote;
}

export interface ToxicityMetric {
  label: string;
  /** 0-100 */
  percentage: number;
  roast: string;
}

export interface ChatAward {
  award_title: string;
  winner: string;
  reason: string;
}

export interface QuoteReceipt extends EvidenceQuote {
  roast: string;
}

export interface PremiumContent {
  secondary_user_profile: UserRoastProfile;
  /** Absent on reports generated before the expanded schema. */
  toxicity_metrics?: ToxicityMetric[];
  toxic_traits: ToxicTrait[];
  /** Absent on reports generated before the expanded schema. */
  chat_awards?: ChatAward[];
  the_unspoken_truth: string;
  final_verdict: string;
  /** The sections below are absent on reports generated before they were added. */
  additional_profiles?: UserRoastProfile[];
  relationship_deep_dive?: string;
  red_flags_verdict?: string;
  quote_receipts?: QuoteReceipt[];
  standup_roast?: string;
}

/** A locked text: a few real opening words, then only the lengths of the hidden ones. */
export interface RedactedText {
  visible: string;
  hidden: number[];
}

/** Pre-payment peek at the premium report. Never contains the full premium text. */
export interface LockedPreviewData {
  profile: { user_name: string; roast_title: RedactedText; analysis: RedactedText };
  red_flags: { trait_name: RedactedText; evidence: { sender: string; quote: RedactedText } | null }[];
  toxicity_labels: string[];
  awards: { award_title: RedactedText }[];
  unspoken_truth: RedactedText;
  final_verdict: RedactedText;
  additional_profiles: { user_name: string; analysis: RedactedText }[];
  relationship_deep_dive: RedactedText | null;
  red_flags_verdict: RedactedText | null;
  receipts: { sender: string; quote: RedactedText }[];
  standup_roast: RedactedText | null;
}

export interface ChatRoastReport {
  analysis_metadata: AnalysisMetadata;
  stats_roasts: StatsRoasts;
  free_content: FreeContent;
  paywall_teasers: string[];
  premium_content: PremiumContent;
  stats?: {
    totalMessages: number;
    participants: ParticipantStat[];
  };
}

// ─────────────────────────────────────────────
// DB & API RESPONSE TYPES
// ─────────────────────────────────────────────

export interface SummaryRecord {
  id: string;
  access_token: string;
  title: string;
  free_text: string;
  paid_text: string;
  paid: number;
  stripe_session_id: string | null;
  created_at: string;
  paid_at: string | null;
  expires_at: string;
  email?: string | null;
}

export interface TeaserResponseData {
  id: string;
  title: string;
  intro: string;
  analysis_metadata?: AnalysisMetadata;
  stats_roasts?: StatsRoasts | null;
  /** Quantitative stats; absent on reports created before they existed. */
  metrics?: ChatMetrics | null;
  free_content?: FreeContent;
  paywall_teasers?: string[];
  stats: {
    totalMessages: number;
    participants: ParticipantStat[];
  } | null;
  premium_content?: PremiumContent;
  /** Sent only while the report is unpaid. */
  locked_preview?: LockedPreviewData | null;
  paid: boolean;
  created_at: string;
  token?: string;
  pendingWebhook?: boolean;
  /** Preset code ("he", "en", ...) or the language the user typed. */
  language?: string;
  /** Translated screen labels, only for typed languages. */
  ui?: Record<string, string> | null;
}
