import type { Language, TranslationKey } from "./types";
import en from "./locales/en";

export type TranslationMap = Record<TranslationKey, string>;

const loaders: Partial<Record<Language, () => Promise<{ default: TranslationMap }>>> = {
  fr: () => import("./locales/fr"),
  ar: () => import("./locales/ar"),
  es: () => import("./locales/es"),
  it: () => import("./locales/it"),
  de: () => import("./locales/de"),
};

const cache: Partial<Record<Language, TranslationMap>> = { en };

export function getTranslations(lang: Language): TranslationMap {
  return cache[lang] ?? en;
}

export async function loadTranslations(lang: Language): Promise<TranslationMap> {
  if (cache[lang]) return cache[lang];
  const loader = loaders[lang];
  if (!loader) return en;
  const mod = await loader();
  cache[lang] = mod.default;
  return mod.default;
}

export function t(lang: Language, key: TranslationKey): string {
  return getTranslations(lang)[key] ?? en[key] ?? key;
}
