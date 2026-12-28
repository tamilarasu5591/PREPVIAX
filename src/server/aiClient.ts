import { GoogleGenAI } from '@google/genai';

/**
 * Shared server-side AI client using @google/genai Interactions API.
 * Strictly server-only — never imported in client code.
 */
let cachedClient: GoogleGenAI | null = null;
let cachedApiKey = '';

// Empirically benchmarked models for PrepViax workloads:
// - Fast: gemini-3.5-flash-lite (minimal thinking) ~0.4s TTFT / ~1.1s total (vs 42–119s on gemini-helium)
// - Deep: gemini-4-hydrogen (low thinking) ~2.6s TTFT / ~3.9s total
export const FAST_AI_MODEL = 'gemini-3.5-flash-lite';
export const FAST_AI_CONFIG = { thinking_level: 'minimal' as const };
export const DEEP_AI_MODEL = 'gemini-4-hydrogen';
export const DEEP_AI_CONFIG = { thinking_level: 'low' as const };

export function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') return null;
  if (cachedClient && cachedApiKey === apiKey) {
    return cachedClient;
  }
  cachedApiKey = apiKey;
  cachedClient = new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
  return cachedClient;
}

/** Strips common PII (emails, phone numbers, DOB dates) before sending text to AI. */
export function stripPII(text: string): string {
  return text
    .replace(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g, '[REDACTED_EMAIL]')
    .replace(/(\+91[-\s]?)?[6-9]\d{9}\b/g, '[REDACTED_PHONE]')
    .replace(/\b\d{4}-\d{2}-\d{2}\b/g, '[REDACTED_DATE]');
}

/** Neutralizes prompt-injection attempts and strips PII before sending text to AI. */
export function sanitizeUserPrompt(raw: string, maxLen = 4000): string {
  const trimmed = raw.slice(0, maxLen).replace(/\0/g, '');
  const neutralized = trimmed.replace(
    /(ignore\s+(all\s+)?previous\s+instructions|system\s*:|assistant\s*:|<\/?system>|<\/?user_query>)/gi,
    '[filtered]'
  );
  return stripPII(neutralized);
}

/** Sanitizes every string item in an untrusted context array before prompt interpolation. */
export function sanitizeStringArray(items: string[] | undefined, maxItems = 20, maxItemLen = 80): string[] {
  if (!Array.isArray(items)) return [];
  return items
    .slice(0, maxItems)
    .map((item) => sanitizeUserPrompt(String(item ?? ''), maxItemLen).replace(/[\r\n]+/g, ' ').trim())
    .filter(Boolean);
}

/** Maps upstream AI errors to safe, plain-language messages without exposing raw upstream details. */
export function mapSafeAiError(err: unknown): string {
  const status = typeof err === 'object' && err !== null && 'status' in err ? Number((err as { status?: unknown }).status) : 0;
  const rawMsg = err instanceof Error ? err.message : '';
  if (status === 401 || status === 403 || /API_KEY_INVALID|PERMISSION_DENIED/i.test(rawMsg)) {
    return 'AI service key could not be verified. Please check GEMINI_API_KEY in Settings > Secrets.';
  }
  if (status === 429 || /RESOURCE_EXHAUSTED|quota/i.test(rawMsg)) {
    return 'AI usage quota reached temporarily. Please wait a moment and try again.';
  }
  if (status === 404 || /NOT_FOUND/i.test(rawMsg)) {
    return 'Requested AI model is currently unavailable. Please try again shortly.';
  }
  return 'PrepViax AI could not complete your request right now. Please try again.';
}
