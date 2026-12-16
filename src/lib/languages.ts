// Report language: the six presets are codes, anything else is the free text the user typed.

export const PRESET_LANGUAGES = [
  { code: "he", native: "עברית", label: "עברית", flag: "🇮🇱", english: "Hebrew", locale: "he-IL" },
  { code: "en", native: "English", label: "אנגלית", flag: "🇬🇧", english: "English", locale: "en-GB" },
  { code: "fr", native: "Français", label: "צרפתית", flag: "🇫🇷", english: "French", locale: "fr-FR" },
  { code: "es", native: "Español", label: "ספרדית", flag: "🇪🇸", english: "Spanish", locale: "es-ES" },
  { code: "pt", native: "Português", label: "פורטוגזית", flag: "🇧🇷", english: "Brazilian Portuguese", locale: "pt-BR" },
  { code: "de", native: "Deutsch", label: "גרמנית", flag: "🇩🇪", english: "German", locale: "de-DE" },
] as const;

export type PresetCode = (typeof PRESET_LANGUAGES)[number]["code"];

export const DEFAULT_LANGUAGE: PresetCode = "he";
export const MAX_CUSTOM_LANGUAGE_LENGTH = 30;

export function findPreset(language: string) {
  return PRESET_LANGUAGES.find((p) => p.code === language);
}

/**
 * Canonical form of a language choice, or null if it isn't a plausible language name.
 * The value is placed inside an AI prompt, so only letters, spaces and ()'- are let through.
 */
export function normalizeLanguage(input: unknown): string | null {
  if (input === undefined || input === null || input === "") return DEFAULT_LANGUAGE;
  if (typeof input !== "string") return null;
  const value = input.trim().replace(/\s+/g, " ").toLowerCase();
  const preset = PRESET_LANGUAGES.find(
    (p) => p.code === value || p.label === value || p.english.toLowerCase() === value
  );
  if (preset) return preset.code;
  if (value.length < 2 || value.length > MAX_CUSTOM_LANGUAGE_LENGTH) return null;
  return /^[\p{L}\p{M} ()'’-]+$/u.test(value) ? value : null;
}

/** How the language is named to the model. */
export function languageForPrompt(language: string): string {
  return findPreset(language)?.english ?? `the language the user asked for as "${language}" (the name may be written in Hebrew)`;
}

export function languageLabel(language: string): string {
  return findPreset(language)?.label ?? language;
}

// Hebrew, Arabic, Syriac, Thaana, N'Ko and the Arabic presentation forms
const RTL_CHARS = /[֐-ࣿיִ-﷿ﹰ-﻿]/g;

/**
 * Text direction. Presets are known; for a typed language the generated text itself decides,
 * so "ערבית", "Arabic", "فارسی" or "יידיש" all come out right-to-left without a name list.
 */
export function directionFor(language: string, sampleText = ""): "rtl" | "ltr" {
  if (findPreset(language)) return language === "he" ? "rtl" : "ltr";
  const letters = sampleText.match(/\p{L}/gu)?.length ?? 0;
  const rtl = sampleText.match(RTL_CHARS)?.length ?? 0;
  return letters > 0 && rtl / letters > 0.5 ? "rtl" : "ltr";
}
