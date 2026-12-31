import type { GeminiModelId, GeminiSettings, LanguageOption } from '../types';

const STORAGE_KEYS = {
  API_KEY: 'cliphear_gemini_api_key',
  LANGUAGE: 'cliphear_language',
  MODEL: 'cliphear_gemini_model'
} as const;

const VALID_LANGUAGES: ReadonlySet<LanguageOption> = new Set(['auto', 'ja', 'en']);
const VALID_MODELS: ReadonlySet<GeminiModelId> = new Set([
  'gemini-2.5-flash',
  'gemini-2.5-flash-lite',
  'gemini-2.0-flash'
]);

function safeGetItem(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function safeSetItem(key: string, value: string): void {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // Ignore storage access errors in restricted private browsing modes
  }
}

function safeRemoveItem(key: string): void {
  try {
    window.localStorage.removeItem(key);
  } catch {
    // Ignore storage access errors
  }
}

export function loadSettings(): GeminiSettings {
  const savedKey = safeGetItem(STORAGE_KEYS.API_KEY) ?? '';
  const savedLang = safeGetItem(STORAGE_KEYS.LANGUAGE) as LanguageOption | null;
  const savedModel = safeGetItem(STORAGE_KEYS.MODEL) as GeminiModelId | null;

  return {
    apiKey: savedKey.trim(),
    language: savedLang && VALID_LANGUAGES.has(savedLang) ? savedLang : 'auto',
    model: savedModel && VALID_MODELS.has(savedModel) ? savedModel : 'gemini-2.5-flash'
  };
}

export function saveSettings(settings: GeminiSettings): void {
  const trimmedKey = settings.apiKey.trim();
  if (trimmedKey) {
    safeSetItem(STORAGE_KEYS.API_KEY, trimmedKey);
  } else {
    safeRemoveItem(STORAGE_KEYS.API_KEY);
  }
  safeSetItem(STORAGE_KEYS.LANGUAGE, settings.language);
  safeSetItem(STORAGE_KEYS.MODEL, settings.model);
}

export function clearApiKey(): void {
  safeRemoveItem(STORAGE_KEYS.API_KEY);
}
