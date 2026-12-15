# Project: Chat Wrapped (AI WhatsApp Roast App)

## 1. Product Vision & Business Model
- **Concept:** A viral, "Spotify Wrapped"-style web application that analyzes exported WhatsApp `.txt` chat logs and generates statistical breakdowns alongside a cynical, unfiltered Israeli stand-up style "Roast" in Hebrew.
- **Target Audience:** Israeli users (couples, friend groups, family chats).
- **Monetization (Freemium):**
  - **Free Tier:** All quantitative visual stats (heatmaps, message counts, peak hours, emojis, longest messages) + a Free AI Teaser (headline, intro, dynamic analysis with 2 real proof quotes, primary user roast, and paywall teasers).
  - **Paid Tier (Paywall):** Full AI roast (secondary user profile, toxic traits, unspoken truth, 5-year future verdict).

## 2. Tech Stack & Architecture
- **Framework:** Next.js (App Router), TypeScript, Tailwind CSS.
- **Database:** SQLite (storing report summaries, payment status, and session IDs).
- **AI Engine:** Google Gemini (`gemini-1.5-flash` / `gemini-2.5-flash`) via Google AI Studio API, outputting strict JSON.
- **Payments:** Stripe Checkout + Webhooks (currently in Mock Payment Mode for testing).

## 3. Core Engineering Rules (STRICT)
1. **No AI Mock Data Fallbacks:** NEVER fall back to hardcoded/fake AI roast text if the Gemini API fails. Always surface real errors or implement a retry mechanism (up to 3 retries with a 2s delay for 503 overload errors).
2. **Strict Chat Parser Filtering:** Before calculating stats or sampling quotes for the AI, the parser MUST strip out all WhatsApp system alerts and media placeholders:
   - Encryption notices ("מוצפנות מקצה לקצה", "end-to-end encrypted").
   - Media placeholders ("<המדיה לא נכללה>", "<Media omitted>", "התמונה הושמטה", etc.).
   - Group logs ("הצטרף/ה", "שינה/תה", "יצא/ה", "נוצרה על ידי", "added", "left").
   - Deleted messages ("הודעה זו נמחקה", "This message was deleted").
   - Quotes sampled for the AI must be real conversational messages (at least 4-5 words long).
3. **AI Tone & Language Rules:**
   - All generated report content MUST be in natural, modern Israeli Hebrew with cynical, ruthless humor and slang (e.g., פומו, קרינג', חיים בסרט).
   - The AI must infer participant genders and relationship dynamics from names/text and apply accurate Hebrew grammar (זכר/נקבה/רבים).
   - Always return valid JSON matching the exact schema expected by the frontend (`free_content`, `paywall_teasers`, `premium_content`).
4. **Privacy First:** Never log or permanently store raw uploaded chat `.txt` files on the server after processing.

## 4. Current Development State
- **Payment Status (Mock Mode):** Real Stripe API calls are commented out. The Paywall UI remains active (blur + lock + teasers), and clicking the unlock button simulates a payment by generating a unique dummy `stripe_session_id` (e.g., `mock_session_${id}_${Date.now()}`) to satisfy database UNIQUE constraints and unlock `premium_content`.
- **Next Milestones:** Finalize UI/UX polish on the full report, re-enable real Stripe Checkout & Webhooks, switch Gemini API to Pay-as-you-go for zero-data-retention privacy compliance, and deploy to production.