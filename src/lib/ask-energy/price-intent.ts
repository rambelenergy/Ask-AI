const PRICE_TERMS =
  /\b(price|prices|pricing|cost|harga|prix|precio|prezzo|preis)\b|سعر|أسعار/i;
const COMMODITY_TERMS =
  /\b(oil|crude|brent|wti|petroleum|saharan\s+blend|opec|murban|lng|natural\s+gas|gas|ttf|henry\s+hub|minyak|p[eé]trole|petr[oó]leo|petrolio)\b|نفط|بترول|غاز/i;
const BENCHMARK_TERMS =
  /\b(brent|wti|saharan\s+blend|opec\s+basket|murban|ttf|henry\s+hub)\b/i;
const SINGLE_WORD_OIL =
  /^(oil|crude|minyak|نفط|بترول|p[eé]trole|petr[oó]leo|petrolio)$/i;

/** Short price/commodity queries want market data, not Algeria-Europe policy context. */
export function isPriceFocusedQuery(question: string): boolean {
  const q = question.trim();
  return (
    BENCHMARK_TERMS.test(q) ||
    SINGLE_WORD_OIL.test(q) ||
    (PRICE_TERMS.test(q) && COMMODITY_TERMS.test(q))
  );
}

/** Prepend to Brave's site: filter so price sources survive the 400-char cap. */
export const PRICE_SOURCE_DOMAINS = [
  "eia.gov",
  "opec.org",
  "tradingeconomics.com",
  "oilprice.com",
  "iea.org",
  "argusmedia.com",
  "spglobal.com",
  "sonatrach.com",
];

/** Keep short/multilingual price queries on the price intent during search. */
export function getPriceSearchQueries(question: string): string[] {
  const q = question.trim();
  const isGas = /\b(gas|lng|ttf|henry\s+hub|gaz|غاز)\b/i.test(q);
  const canonical = isGas
    ? "natural gas price today TTF Henry Hub EIA"
    : "crude oil price today Brent WTI EIA";
  return [...new Set([q, `${q} today`, canonical])];
}
