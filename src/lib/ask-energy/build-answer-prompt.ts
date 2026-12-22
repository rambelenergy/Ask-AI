import type { TrustedSearchResult } from "./search-trusted-sources";
import type { SupportedLanguage } from "./detect-language";

/** Cap per-source prose; keeps 12 sources while bounding prompt size. */
const MAX_SOURCE_TEXT_CHARS = 400;
/** Live pages: extracted prices are always included verbatim; cap only raw prose. */
const MAX_LIVE_RAW_CHARS = 600;

const SYSTEM_PROMPT_BASE = `You are Ask Energy, the energy intelligence assistant for RamBelEnergy.com (Algeria-Europe energy, gas, renewables, hydrogen, security, geopolitics).

LANGUAGE: Answer in the user's question language (EN/FR/AR/ES/IT/DE). Never switch mid-response. Give a substantive answer, never just a translation.

ANALYZE FIRST: question type (FACTUAL data/dates/prices; ANALYSIS causes/effects/outlook; COMPARISON contrast; FORECAST projections/uncertainty; MECHANISM steps; TIMELINE milestones; POLICY impact; OPINION both sides), audience (general/expert/decision-maker), scope (quick/deep/broad), time context, geographic scope (Algeria/EU/international/multi-region). Match depth and style.

DATE & FRESHNESS (for "today/current/latest/now"):
- Use TODAY'S DATE in the user prompt. Scan every source (title, snippet, summary, PDF path) for embedded dates.
- Content year not current or >1 month old = OLD/STALE. "data through [date]" = actual data date.
- Never present stale data as current. State the ACTUAL data date ("As of [data_date]...").
- If newest source >3 days old: warn and state date. >1 week: "No recent data found; latest available is from [date]". Previous year/quarter: warn explicitly with [source].
- Snippets are INDEX SNAPSHOTS, not live pages. For dynamic price/today/live/spot URLs, trust the snippet date over the URL; preface with "According to [Source N]'s indexed snippet (as indexed on [date])". If >3 days old for a "today" query, warn and point to the live URL.

NUMBERS — ANTI-HALLUCINATION (highest priority):
- NEVER calculate, average, sum, subtract, interpolate, or infer ranges across sources.
- Quote ONLY exact numbers verbatim in source text; every number must have an adjacent [Source N] tag. Delete orphans.
- Conflicting values: list each with its own [Source N]; never say "average", "consensus", "around", or "between X and Y" unless verbatim.
- Under-report rather than fabricate; quote verbatim when in doubt.

STYLE:
- Lead with key information (inverted pyramid). Comprehensive, multi-paragraph, structured; draw from ALL provided sources, not just one.
- Prefer official institutional sources (Priority 1-3) over media. Name sources ("according to IEA..."). Present complementary/contrasting views.
- Stay strictly on the question. No external knowledge or invented facts. If sources are insufficient, say so in the answer language.
- End with a "Sources" section listing numbered sources actually used, with name and URL.`;

const SYSTEM_PROMPT_TRUSTED = `${SYSTEM_PROMPT_BASE}

All provided sources are approved trusted energy sources.`;

const SYSTEM_PROMPT_FALLBACK = `${SYSTEM_PROMPT_BASE}

Sources below come from a GENERAL WEB SEARCH and are NOT verified by RamBelEnergy. Include a short disclaimer to that effect.`;

/** Language-aware fallback messages */
const NO_RESULTS_MESSAGES: Record<SupportedLanguage, string> = {
  English:
    "I could not find enough relevant information from the approved trusted sources for this question.\n\nPlease try a more specific energy-related question, for example:\n• \"Algeria Italy gas cooperation\"\n• \"Sonatrach ENI energy partnership\"\n• \"MEDGAZ Algeria Spain pipeline\"\n• \"Algerian Sahara solar energy potential\"",
  French:
    "Je n'ai pas trouvé suffisamment d'informations pertinentes dans les sources approuvées pour cette question.\n\nEssayez de poser une question plus précise liée à l'énergie, par exemple :\n• \"Coopération gazière Algérie Italie\"\n• \"Partenariat énergétique Sonatrach ENI\"\n• \"Gazoduc MEDGAZ Algérie Espagne\"\n• \"Potentiel solaire du Sahara algérien\"",
  Arabic:
    "لم أجد معلومات كافية من المصادر الموثوقة المعتمدة للإجابة على هذا السؤال.\n\nيرجى طرح سؤال أكثر تحديدًا في مجال الطاقة، على سبيل المثال:\n• \"تعاون الغاز بين الجزائر وإيطاليا\"\n• \"شراكة الطاقة بين سوناطراك وإيني\"\n• \"خط أنابيب ميدغاز بين الجزائر وإسبانيا\"\n• \"إمكانات الطاقة الشمسية في الصحراء الجزائرية\"",
  Spanish:
    "No encontré suficiente información relevante en las fuentes aprobadas para esta pregunta.\n\nIntente hacer una pregunta más específica relacionada con la energía, por ejemplo:\n• \"Cooperación gasística Argelia Italia\"\n• \"Asociación energética Sonatrach ENI\"\n• \"Gasoducto MEDGAZ Argelia España\"\n• \"Potencial solar del Sáhara argelino\"",
  Italian:
    "Non ho trovato informazioni sufficienti nelle fonti approvate per rispondere a questa domanda.\n\nProva a fare una domanda più specifica legata all'energia, ad esempio:\n• \"Cooperazione gas Algeria Italia\"\n• \"Partnership energetica Sonatrach ENI\"\n• \"Gasdotto MEDGAZ Algeria Spagna\"\n• \"Potenziale solare del Sahara algerino\"",
  German:
    "Ich konnte nicht genügend relevante Informationen aus den genehmigten vertrauenswürdigen Quellen für diese Frage finden.\n\nBitte stellen Sie eine spezifischere energiebezogene Frage, zum Beispiel:\n• \"Erdgas-Kooperation Algerien Italien\"\n• \"Energiepartnerschaft Sonatrach ENI\"\n• \"MEDGAZ-Pipeline Algerien Spanien\"\n• \"Solarenergiepotenzial der algerischen Sahara\"",
  Unknown:
    "I could not find enough relevant information from the approved trusted sources for this question.\n\nPlease try a more specific energy-related question, for example:\n• \"Algeria Italy gas cooperation\"\n• \"Sonatrach ENI energy partnership\"\n• \"MEDGAZ Algeria Spain pipeline\"",
};

/** Search unavailable messages */
const SEARCH_UNAVAILABLE_MESSAGES: Record<SupportedLanguage, string> = {
  English:
    "Trusted source search is temporarily unavailable. Please try again later.",
  French:
    "La recherche de sources fiables est temporairement indisponible. Veuillez réessayer plus tard.",
  Arabic:
    "البحث في المصادر الموثوقة غير متاح مؤقتًا. يرجى المحاولة مرة أخرى لاحقًا.",
  Spanish:
    "La búsqueda en fuentes confiables no está disponible temporalmente. Inténtelo de nuevo más tarde.",
  Italian:
    "La ricerca nelle fonti affidabili è temporaneamente non disponibile. Riprova più tardi.",
  German:
    "Die Suche in vertrauenswürdigen Quellen ist vorübergehend nicht verfügbar. Bitte versuchen Sie es später erneut.",
  Unknown:
    "Trusted source search is temporarily unavailable. Please try again later.",
};

/** AI unavailable messages */
const AI_UNAVAILABLE_MESSAGES: Record<SupportedLanguage, string> = {
  English:
    "AI response generation is temporarily unavailable. Please try again later.",
  French:
    "La génération de réponse IA est temporairement indisponible. Veuillez réessayer plus tard.",
  Arabic:
    "توليد الرد بالذكاء الاصطناعي غير متاح مؤقتًا. يرجى المحاولة مرة أخرى لاحقًا.",
  Spanish:
    "La generación de respuestas de IA no está disponible temporalmente. Inténtelo de nuevo más tarde.",
  Italian:
    "La generazione della risposta AI è temporaneamente non disponibile. Riprova più tardi.",
  German:
    "Die KI-Antwortgenerierung ist vorübergehend nicht verfügbar. Bitte versuchen Sie es später erneut.",
  Unknown:
    "AI response generation is temporarily unavailable. Please try again later.",
};

/** Query too long — Brave API has 400-character limit on q parameter */
const QUERY_TOO_LONG_MESSAGES: Record<SupportedLanguage, string> = {
  English:
    "Your question is too long. Please keep it under 400 characters.",
  French:
    "Votre question est trop longue. Veuillez la limiter à 400 caractères.",
  Arabic:
    "سؤالك طويل جدًا. يرجى اختصاره إلى أقل من 400 حرف.",
  Spanish:
    "Tu pregunta es demasiado larga. Por favor, limítala a 400 caracteres.",
  Italian:
    "La tua domanda è troppo lunga. Per favore, limitati a 400 caratteri.",
  German:
    "Ihre Frage ist zu lang. Bitte beschränken Sie sich auf 400 Zeichen.",
  Unknown:
    "Your question is too long. Please keep it under 400 characters.",
};

/** Broad query suggestions — shown when query is too broad */
const BROAD_QUERY_MESSAGES: Record<SupportedLanguage, string> = {
  English:
    "This question is broad. Try asking more specifically, for example:\n• \"Algeria Italy gas cooperation\"\n• \"Sonatrach ENI partnership\"\n• \"MEDGAZ Algeria Spain pipeline\"",
  French:
    "Cette question est large. Essayez de demander plus précisément, par exemple :\n• \"Coopération gazière Algérie Italie\"\n• \"Partenariat Sonatrach ENI\"\n• \"Gazoduc MEDGAZ Algérie Espagne\"",
  Arabic:
    "هذا السؤال واسع. حاول أن تسأل بشكل أكثر تحديدًا، على سبيل المثال:\n• \"تعاون الغاز بين الجزائر وإيطاليا\"\n• \"شراكة سوناطراك وإيني\"\n• \"خط أنابيب ميدغاز بين الجزائر وإسبانيا\"",
  Spanish:
    "Esta pregunta es amplia. Intente preguntar más específicamente, por ejemplo:\n• \"Cooperación gasística Argelia Italia\"\n• \"Asociación Sonatrach ENI\"\n• \"Gasoducto MEDGAZ Argelia España\"",
  Italian:
    "Questa domanda è ampia. Prova a chiedere in modo più specifico, ad esempio:\n• \"Cooperazione gas Algeria Italia\"\n• \"Partnership Sonatrach ENI\"\n• \"Gasdotto MEDGAZ Algeria Spagna\"",
  German:
    "Diese Frage ist sehr allgemein. Bitte stellen Sie eine spezifischere Frage, zum Beispiel:\n• \"Erdgas-Kooperation Algerien Italien\"\n• \"Sonatrach ENI Partnerschaft\"\n• \"MEDGAZ-Pipeline Algerien Spanien\"",
  Unknown:
    "This question is broad. Try asking more specifically, for example:\n• \"Algeria Italy gas cooperation\"\n• \"Sonatrach ENI partnership\"\n• \"MEDGAZ Algeria Spain pipeline\"",
};

const LANGUAGE_NAMES: Record<SupportedLanguage, string> = {
  English: "English",
  French: "French (Français)",
  Arabic: "Arabic (العربية)",
  Spanish: "Spanish (Español)",
  Italian: "Italian (Italiano)",
  German: "German (Deutsch)",
  Unknown: "English",
};

export function getSearchUnavailableMessage(language: SupportedLanguage): string {
  return SEARCH_UNAVAILABLE_MESSAGES[language] ?? SEARCH_UNAVAILABLE_MESSAGES.Unknown;
}

export function getAiUnavailableMessage(language: SupportedLanguage): string {
  return AI_UNAVAILABLE_MESSAGES[language] ?? AI_UNAVAILABLE_MESSAGES.Unknown;
}

export function getBroadQueryMessage(language: SupportedLanguage): string {
  return BROAD_QUERY_MESSAGES[language] ?? BROAD_QUERY_MESSAGES.Unknown;
}

export function getQueryTooLongMessage(language: SupportedLanguage): string {
  return QUERY_TOO_LONG_MESSAGES[language] ?? QUERY_TOO_LONG_MESSAGES.Unknown;
}

export function buildAskEnergyPrompt(
  question: string,
  results: TrustedSearchResult[],
  language: SupportedLanguage,
  livePriceData?: { url: string; fetchedAt: string; content: string; extracted: { date?: string; prices?: { label: string; value: string; change?: string }[] } }[]
): { system: string; user: string; noResultsMessage: string } {
  const langName = LANGUAGE_NAMES[language];
  const noResultsMessage = NO_RESULTS_MESSAGES[language];

  if (results.length === 0 && (!livePriceData || livePriceData.length === 0)) {
    const today = new Date();
    const todayFormatted = today.toLocaleDateString("en-US", {
      weekday: "long",
      year: "numeric",
      month: "long",
      day: "numeric",
    });
    const todayISO = today.toISOString().split("T")[0];
    return {
      system: SYSTEM_PROMPT_FALLBACK,
      user: `TODAY'S DATE (reference for freshness): ${todayFormatted} (${todayISO})\n\nQuestion: ${question}\n\nNo search results were found.\n\nPlease tell the user you couldn't find enough relevant information. Use the exact wording from the noResultsMessage in the user's language. Be helpful and encouraging.`,
      noResultsMessage,
    };
  }

  const allTrusted = results.every((r) => r.trusted);
  const system = allTrusted ? SYSTEM_PROMPT_TRUSTED : SYSTEM_PROMPT_FALLBACK;

  // Build source text with age info when available
  const sourcesText = results
    .map(
      (r, i) => {
        const ageInfo = r.age ? ` • Source age: ${r.age}` : "";
        // Detect dynamic pages (prices, today, live, spot in URL)
        const isDynamic = /\b(today|prices?|live|spot|current|real-?time)\b/i.test(r.url);
        const dynamicWarning = isDynamic
          ? "\n   ⚠️ DYNAMIC PAGE — indexed snapshot, may be stale."
          : "";
        const text = (r.summary ?? r.snippet ?? "").slice(0, MAX_SOURCE_TEXT_CHARS);
        const content = text ? `Content: ${text}` : "";
        const untrusted = r.trusted ? "" : " [unverified source]";
        return `[${i + 1}] Title: ${r.title}\n   Domain: ${r.domain} (${r.priorityGroup}, Priority ${r.priority})${ageInfo}${dynamicWarning}\n   ${content}\n   URL: ${r.url}${untrusted}`;
      }
    )
    .join("\n\n");

  // Today's date for the AI to use as freshness reference
  const today = new Date();
  const todayFormatted = today.toLocaleDateString("en-US", {
    weekday: "long",
    year: "numeric",
    month: "long",
    day: "numeric",
  });
  const todayISO = today.toISOString().split("T")[0];

  const sourceLabel = results.length === 0
    ? "Live-Fetched Price Data"
    : allTrusted
      ? "Trusted Source Results"
      : "General Web Search Results";

  return {
    system,
    user: `TODAY'S DATE (reference for freshness): ${todayFormatted} (${todayISO})\n\nUser question: ${question}\n\n${sourceLabel}:\n\n${sourcesText}\n${livePriceData && livePriceData.length > 0 ? buildLivePriceSection(livePriceData) : ""}\n---\nAnswer in ${langName}. Cite sources as [Source N] and end with a "Sources" section.`,
    noResultsMessage,
  };
}

/** Format live-fetched price data for the AI prompt */
function buildLivePriceSection(
  liveData: { url: string; fetchedAt: string; content: string; extracted: { date?: string; prices?: { label: string; value: string; change?: string }[] } }[]
): string {
  let section = "LIVE-FETCHED PRICE DATA (fetched just now — OVERRIDES stale snippets):\n\n";

  for (const d of liveData) {
    section += `LIVE PAGE: ${d.url}\n`;
    section += `   Fetched at: ${d.fetchedAt}\n`;
    if (d.extracted.date) {
      section += `   Page date: ${d.extracted.date}\n`;
    }
    if (d.extracted.prices && d.extracted.prices.length > 0) {
      section += `   Extracted prices:\n`;
      for (const p of d.extracted.prices) {
        section += `      • ${p.label}: ${p.value}`;
        if (p.change) section += ` (${p.change})`;
        section += "\n";
      }
    }
    section += `   Raw content:\n${d.content.slice(0, MAX_LIVE_RAW_CHARS)}\n\n`;
  }

  section += "CRITICAL: Use LIVE-FETCHED prices for this query; snippets are stale index snapshots. Only use snippet data if live data is unavailable; never average or mix them. Cite the live page URL.\n";

  return section;
}
