import type { LockedPreviewData, PremiumContent, RedactedText } from "./types";

/**
 * Builds the pre-payment peek at the premium report. Runs on the server only.
 * The browser gets a few opening words and the LENGTHS of the rest (drawn as redaction bars),
 * so the locked text can't be recovered from DevTools or the network tab.
 */

const MAX_HIDDEN_WORDS = 26;
const MAX_WORD_LENGTH = 12;

function redact(text: string | undefined, visibleWords: number): RedactedText {
  const words = (text || "").split(/\s+/).filter(Boolean);
  // At least one word always stays hidden
  const shown = Math.max(0, Math.min(visibleWords, words.length - 1));
  return {
    visible: words.slice(0, shown).join(" "),
    hidden: words.slice(shown, shown + MAX_HIDDEN_WORDS).map((w) => Math.min(w.length, MAX_WORD_LENGTH)),
  };
}

export function buildLockedPreview(premium: PremiumContent): LockedPreviewData {
  const profile = premium.secondary_user_profile;
  const traits = premium.toxic_traits || [];
  const awards = premium.chat_awards || [];

  return {
    profile: {
      user_name: profile.user_name,
      roast_title: redact(profile.roast_title, 0),
      analysis: redact(profile.psychological_analysis, 4),
    },
    red_flags: traits.map((t) => ({
      trait_name: redact(t.trait_name, 1),
      evidence: t.evidence_quote
        ? { sender: t.evidence_quote.sender, quote: redact(t.evidence_quote.text, 2) }
        : null,
    })),
    toxicity_labels: (premium.toxicity_metrics || []).map((m) => m.label),
    awards: awards.map((a, i) => ({ award_title: redact(a.award_title, i === 0 ? 2 : 1) })),
    unspoken_truth: redact(premium.the_unspoken_truth, 4),
    final_verdict: redact(premium.final_verdict, 4),
    additional_profiles: (premium.additional_profiles || []).map((p) => ({
      user_name: p.user_name,
      analysis: redact(p.psychological_analysis, 3),
    })),
    relationship_deep_dive: premium.relationship_deep_dive ? redact(premium.relationship_deep_dive, 4) : null,
    red_flags_verdict: premium.red_flags_verdict ? redact(premium.red_flags_verdict, 3) : null,
    receipts: (premium.quote_receipts || []).map((r) => ({ sender: r.sender, quote: redact(r.text, 2) })),
    standup_roast: premium.standup_roast ? redact(premium.standup_roast, 5) : null,
  };
}
