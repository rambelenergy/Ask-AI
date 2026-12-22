"use client";

import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
  useSyncExternalStore,
} from "react";
import type { Language, TranslationKey } from "@/lib/i18n/types";
import { DEFAULT_LANGUAGE, LANGUAGES } from "@/lib/i18n/types";
import { getTranslations, loadTranslations, type TranslationMap } from "@/lib/i18n/translations";

const STORAGE_KEY = "rambelenergy-lang";

interface LanguageContextValue {
  language: Language;
  setLanguage: (lang: Language) => void;
  t: (key: TranslationKey) => string;
  dir: "ltr" | "rtl";
}

const LanguageContext = createContext<LanguageContextValue>({
  language: DEFAULT_LANGUAGE,
  setLanguage: () => {},
  t: (key) => key,
  dir: "ltr",
});

export function useLanguage(): LanguageContextValue {
  return useContext(LanguageContext);
}

function subscribeLanguage(callback: () => void) {
  window.addEventListener("storage", callback);
  return () => window.removeEventListener("storage", callback);
}

function getLanguageSnapshot(): Language {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored && LANGUAGES.some((l) => l.code === stored)) return stored as Language;
  } catch {
    // localStorage unavailable
  }
  return DEFAULT_LANGUAGE;
}

function getServerLanguage(): Language {
  return DEFAULT_LANGUAGE;
}

export function LanguageProvider({ children }: { children: React.ReactNode }) {
  const storedLanguage = useSyncExternalStore(
    subscribeLanguage,
    getLanguageSnapshot,
    getServerLanguage
  );
  const [override, setOverride] = useState<Language | null>(null);
  const language = override ?? storedLanguage;
  const [map, setMap] = useState<TranslationMap>(() => getTranslations(DEFAULT_LANGUAGE));

  useEffect(() => {
    let cancelled = false;
    loadTranslations(language).then((loaded) => {
      if (!cancelled) setMap(loaded);
    });
    return () => {
      cancelled = true;
    };
  }, [language]);

  const setLanguage = useCallback((lang: Language) => {
    setOverride(lang);
    try {
      localStorage.setItem(STORAGE_KEY, lang);
    } catch {
      // silent fail
    }
  }, []);

  // Update document direction and lang attribute
  useEffect(() => {
    const dir = LANGUAGES.find((l) => l.code === language)?.dir ?? "ltr";
    document.documentElement.dir = dir;
    document.documentElement.lang = language;
  }, [language]);

  const dir = LANGUAGES.find((l) => l.code === language)?.dir ?? "ltr";

  const value = {
    language,
    setLanguage,
    t: useCallback(
      (key: TranslationKey) => map[key] ?? getTranslations(DEFAULT_LANGUAGE)[key] ?? key,
      [map]
    ),
    dir,
  };

  return (
    <LanguageContext.Provider value={value}>
      {children}
    </LanguageContext.Provider>
  );
}
