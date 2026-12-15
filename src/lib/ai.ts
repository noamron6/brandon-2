import Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";
import {
  ChatContext,
  ParticipantStat,
  ChatRoastReport,
} from "./types";
import { ParsedMessage, isSystemOrGarbageMessage } from "./parser";

// ─────────────────────────────────────────────
// SYSTEM PROMPT
// ─────────────────────────────────────────────

const SYSTEM_PROMPT = `You are a brilliant, ruthless, and deeply cynical Israeli stand-up comedian and psychological profiler. Your job is to analyze a WhatsApp chat history and roast the participants mercilessly.

CRITICAL INSTRUCTIONS:
1. GENDER & TONE: First, analyze the names and chat text to determine the gender of the participants (Male, Female, or Mixed) and the relationship (Friends, Couple, Family). YOU MUST use the correct Hebrew pronouns and grammar for them.
2. LENGTH & DEPTH: Do not write short, polite sentences. Write long, piercing, hilarious paragraphs. Exaggerate their flaws, mock their texting habits, and act exhausted by their nonsense.
3. SLANG: Use modern, authentic Israeli slang (e.g., פומו, חיבס, נסחפים, קרינג', חיים בסרט).
4. LANGUAGE: The output MUST be entirely in Hebrew (except JSON keys).
5. QUOTES: Use ONLY real, verbatim quotes from the provided message sample. Never invent quotes. NEVER quote system messages like encryption notices or media omitted.

Return ONLY a valid JSON object with this exact structure, without any Markdown or text outside the JSON:

{
  "analysis_metadata": {
    "inferred_relationship": "e.g., זוג, חברות טובות, חבורת בנים",
    "grammar_used": "e.g., נקבה רבות, זכר רבים"
  },
  "free_content": {
    "headline": "A provocative, tabloid-style headline mentioning participant names.",
    "opening_intro": "3-4 long sentences expressing shock and disgust. Mention the total messages and describe the vibe as if you suffered reading it.",
    "dynamic_analysis": {
      "section_title": "A sarcastic title for their communication dynamic.",
      "intro_text": "A full paragraph analyzing their weirdest shared habit.",
      "proof_quotes": [
        {
          "sender": "Name",
          "context": "Time/Date or situation",
          "text": "Exact verbatim quote 1 from the sample."
        },
        {
          "sender": "Name",
          "context": "Time/Date or situation",
          "text": "Exact verbatim quote 2 from the sample."
        }
      ],
      "punchline_text": "2-3 sentences mocking these specific quotes."
    },
    "primary_user_profile": {
      "user_name": "The primary user name.",
      "roast_title": "Humiliating, funny Hebrew title.",
      "psychological_analysis": "A deep, long mocking paragraph (4-5 sentences) analyzing their psychological flaws based on how they text."
    }
  },
  "paywall_teasers": [
    "A brutal hint about the other participant's profile.",
    "A hint about their red flags or toxic habits.",
    "A satirical prediction about their future together."
  ],
  "premium_content": {
    "secondary_user_profile": {
      "user_name": "The other main participant.",
      "roast_title": "Humiliating title for them.",
      "psychological_analysis": "A deep, long mocking paragraph (4-5 sentences) roasting them for being passive-aggressive, needy, or delusional."
    },
    "toxic_traits": [
      {
        "trait_name": "Name of a toxic trait they share.",
        "explanation": "A hilarious paragraph explaining how this trait manifests in their daily texts."
      },
      {
        "trait_name": "Another toxic trait.",
        "explanation": "Roasting their specific annoying habits."
      }
    ],
    "the_unspoken_truth": "A brutal, funny paragraph revealing the elephant in the room about their relationship.",
    "final_verdict": "A long concluding paragraph summarizing where this relationship is heading in 5 years."
  }
}`;

// ─────────────────────────────────────────────
// ZOD VALIDATION SCHEMA
// ─────────────────────────────────────────────

const UserRoastProfileSchema = z.object({
  user_name: z.string().min(1),
  roast_title: z.string().min(3),
  psychological_analysis: z.string().min(20),
});

const ProofQuoteSchema = z.object({
  sender: z.string(),
  context: z.string(),
  text: z.string(),
});

const ChatRoastZodSchema = z.object({
  analysis_metadata: z.object({
    inferred_relationship: z.string().min(2),
    grammar_used: z.string().min(2),
  }),
  free_content: z.object({
    headline: z.string().min(5),
    opening_intro: z.string().min(20),
    dynamic_analysis: z.object({
      section_title: z.string().min(3),
      intro_text: z.string().min(10),
      proof_quotes: z.array(ProofQuoteSchema).min(1),
      punchline_text: z.string().min(10),
    }),
    primary_user_profile: UserRoastProfileSchema,
  }),
  paywall_teasers: z.array(z.string().min(5)).min(1).max(5),
  premium_content: z.object({
    secondary_user_profile: UserRoastProfileSchema,
    toxic_traits: z.array(
      z.object({
        trait_name: z.string().min(3),
        explanation: z.string().min(10),
      })
    ).min(1),
    the_unspoken_truth: z.string().min(20),
    final_verdict: z.string().min(20),
  }),
});

type ChatRoastContent = z.infer<typeof ChatRoastZodSchema>;

// ─────────────────────────────────────────────
// JSON CLEANER
// ─────────────────────────────────────────────

function cleanAndParseJson(raw: string): any {
  let cleaned = raw.trim();
  if (cleaned.startsWith("```json")) cleaned = cleaned.slice(7);
  else if (cleaned.startsWith("```")) cleaned = cleaned.slice(3);
  if (cleaned.endsWith("```")) cleaned = cleaned.slice(0, -3);
  return JSON.parse(cleaned.trim());
}

// ─────────────────────────────────────────────
// GEMINI CALLER (REST)
// ─────────────────────────────────────────────

const GEMINI_MAX_ATTEMPTS = 3;
const GEMINI_RETRY_DELAY_MS = 2000;

async function callGemini(apiKey: string, prompt: string): Promise<ChatRoastContent> {
  const model = process.env.GEMINI_MODEL || "gemini-2.5-flash";
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey.trim()}`;

  for (let attempt = 1; ; attempt++) {
    let retryable = false;
    try {
      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          system_instruction: {
            parts: [{ text: SYSTEM_PROMPT }],
          },
          contents: [
            {
              role: "user",
              parts: [{ text: prompt }],
            },
          ],
          generationConfig: {
            temperature: 0.92,
            responseMimeType: "application/json",
          },
        }),
      });

      if (!res.ok) {
        retryable = res.status === 503;
        throw new Error(`Gemini (${model}) error (${res.status}): ${await res.text()}`);
      }

      // A truncated or malformed answer is usually fixed by asking again
      retryable = true;
      const data = await res.json();
      const text = data.candidates?.[0]?.content?.parts?.[0]?.text;
      if (!text) throw new Error(`Gemini (${model}) returned empty content`);
      return ChatRoastZodSchema.parse(cleanAndParseJson(text));
    } catch (err: any) {
      console.warn(`[AI Chat Roast] Gemini attempt ${attempt}/${GEMINI_MAX_ATTEMPTS} failed:`, err.message || err);
      if (!retryable || attempt === GEMINI_MAX_ATTEMPTS) throw err;
      await new Promise((r) => setTimeout(r, GEMINI_RETRY_DELAY_MS));
    }
  }
}

// ─────────────────────────────────────────────
// CLAUDE CALLER (SDK)
// ─────────────────────────────────────────────

async function callClaude(apiKey: string, prompt: string): Promise<any> {
  const model = process.env.CLAUDE_MODEL || "claude-3-5-sonnet-20241022";
  const anthropic = new Anthropic({ apiKey: apiKey.trim() });

  const response: any = await (anthropic.messages.create as any)({
    model,
    max_tokens: 3000,
    temperature: 0.93,
    system: SYSTEM_PROMPT,
    messages: [{ role: "user", content: prompt }],
  });

  const firstBlock = response.content?.[0];
  if (!firstBlock || firstBlock.type !== "text") {
    throw new Error("Claude returned non-text response");
  }

  return cleanAndParseJson(firstBlock.text);
}

// ─────────────────────────────────────────────
// MAIN GENERATOR (Calls Gemini or Claude)
// ─────────────────────────────────────────────

export async function generateChatRoastReport(
  participants: ParticipantStat[],
  context: ChatContext,
  userParticipant: string | undefined,
  totalMessages: number,
  sampleMessages: ParsedMessage[]
): Promise<ChatRoastReport> {
  const geminiKey = process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY;
  const anthropicKey = process.env.ANTHROPIC_API_KEY;

  // Filter messages to clean out WhatsApp system disclaimers
  const filteredMessages = sampleMessages.filter(
    (m) =>
      !isSystemOrGarbageMessage(m.text) &&
      m.text.length >= 3 &&
      !m.text.includes("הוצפנו") &&
      !m.text.includes("מוצפנות") &&
      !m.text.includes("שיחה קולית")
  );

  const hasGemini = Boolean(geminiKey?.trim()) && !geminiKey!.includes("your-gemini-key");
  const hasClaude = Boolean(anthropicKey?.trim()) && !anthropicKey!.includes("your-anthropic-key");

  if (!hasGemini && !hasClaude) {
    throw new Error("שירות הניתוח לא מוגדר: חסר מפתח GEMINI_API_KEY בקובץ .env.local");
  }

  const contextHebrewMap: Record<ChatContext, string> = {
    couple: "קשר רומנטי / זוגי",
    friends: "קבוצת חברים",
    best_friends: "חברים הכי טובים",
    family: "קבוצה משפחתית",
  };

  const otherNames = participants
    .filter((p) => p.name !== userParticipant)
    .map((p) => p.name)
    .join(", ");

  const participantBreakdown = participants
    .map((p) => `${p.name}: ${p.count} הודעות (${p.percentage}%)`)
    .join(", ");

  // Pick up to 50 genuine conversation messages across the chat
  const step = Math.max(1, Math.floor(filteredMessages.length / 50));
  const messageSample = filteredMessages
    .filter((_, i) => i % step === 0)
    .slice(0, 50)
    .map((m) => `[${m.time || "?"}] ${m.sender}: ${m.text}`)
    .join("\n");

  const userPrompt = `Analyze this chat and generate the full roast report.

- Primary User: ${userParticipant || participants[0]?.name || "לא ידוע"}
- Other Participants: ${otherNames || "לא ידוע"}
- Chat Type: ${contextHebrewMap[context] || "קבוצת חברים"}
- Total Messages: ${totalMessages}
- Participant breakdown: ${participantBreakdown}

Selected messages for quotes (use ONLY these real messages for proof_quotes — exact verbatim text):
${messageSample || "(no sample available)"}

Generate the JSON now.`;

  // Attempt 1: Gemini (if key exists)
  if (hasGemini) {
    try {
      console.log("[AI Chat Roast] Calling Google Gemini...");
      const report = await callGemini(geminiKey!, userPrompt);
      return {
        ...report,
        stats: { totalMessages, participants },
      } as ChatRoastReport;
    } catch (err: any) {
      console.warn("[AI Chat Roast] Gemini call failed:", err.message || err);
    }
  }

  // Attempt 2: Claude (if key exists)
  if (hasClaude) {
    try {
      console.log("[AI Chat Roast] Calling Claude...");
      const rawJson = await callClaude(anthropicKey!, userPrompt);
      const validated = ChatRoastZodSchema.parse(rawJson);
      return {
        ...validated,
        stats: { totalMessages, participants },
      } as ChatRoastReport;
    } catch (err: any) {
      console.warn("[AI Chat Roast] Claude call failed:", err.message || err);
    }
  }

  throw new Error("שירות הבינה המלאכותית עמוס או לא זמין כרגע, ולא הצלחנו להפיק את הדוח. נסו שוב בעוד כמה דקות.");
}
