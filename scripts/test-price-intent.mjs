#!/usr/bin/env node
/**
 * Unit checks for short price/commodity intent in Ask Energy.
 * Run: node scripts/test-price-intent.mjs
 * Compiles src/lib/ask-energy/*.ts in memory (via TypeScript) — no extra deps.
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const src = path.join(root, "src/lib/ask-energy");
const out = fs.mkdtempSync(path.join(os.tmpdir(), "ask-energy-intent-"));

for (const file of fs.readdirSync(src).filter((f) => f.endsWith(".ts"))) {
  const raw = fs.readFileSync(path.join(src, file), "utf8");
  const rewritten = raw.replace(/from "(\.\/[^"]+)"/g, 'from "$1.mjs"');
  const js = ts.transpileModule(rewritten, {
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  fs.writeFileSync(path.join(out, file.replace(/\.ts$/, ".mjs")), js);
}

const { expandEnergyQuery } = await import(path.join(out, "expand-query.mjs"));
const { isPriceFocusedQuery, PRICE_SOURCE_DOMAINS } = await import(
  path.join(out, "price-intent.mjs")
);
const { getTrustedDomainsForCategory } = await import(
  path.join(out, "trusted-sources.mjs")
);
const { buildAskEnergyPrompt } = await import(
  path.join(out, "build-answer-prompt.mjs")
);
const { categorizeQuestion } = await import(
  path.join(out, "categorize-question.mjs")
);

// 1. Intent classification
for (const q of [
  "oil price", "oil prices", "crude oil price", "brent", "WTI", "oil",
  "gas price", "natural gas price", "harga minyak", "prix du pétrole",
  "أسعار النفط", "Saharan Blend", "TTF",
]) {
  assert.equal(isPriceFocusedQuery(q), true, `should be price-focused: ${q}`);
}
for (const q of [
  "Algerian gas exports to Europe", "solar", "hydrogen", "MEDGAZ",
  "energy security in Algeria", "cost of solar in Algeria",
]) {
  assert.equal(isPriceFocusedQuery(q), false, `should NOT be price-focused: ${q}`);
}

// 2. Expansion keeps price intent without Algeria/Europe pollution
for (const q of ["oil price", "brent", "harga minyak", "prix du pétrole"]) {
  const queries = expandEnergyQuery(q, "English");
  assert.equal(queries[0], q);
  assert.ok(
    queries.some((s) => s.includes("crude oil price today Brent WTI EIA")),
    `missing English canonical price query for ${q}: ${queries.join(" | ")}`
  );
  assert.ok(
    queries.every((s) => !s.includes("Algeria Europe") && !s.includes("natural gas energy cooperation")),
    `Algeria/Europe pollution for ${q}: ${queries.join(" | ")}`
  );
}
assert.ok(
  expandEnergyQuery("gas price", "English").some((s) => s.includes("natural gas price today TTF Henry Hub EIA"))
);
assert.ok(
  expandEnergyQuery("MEDGAZ", "English").some((s) => s.includes("Algeria")),
  "non-price short glossary queries must keep Algeria context"
);

// 3. Price sources survive Brave's 400-char site: filter
const cat = categorizeQuestion("oil price", "English");
const domains = [...new Set([...PRICE_SOURCE_DOMAINS, ...getTrustedDomainsForCategory(cat.preferredGroups)])];
let braveQ = "oil price";
for (const d of domains) {
  const clause = (braveQ === "oil price" ? " site:" : " OR site:") + d;
  if (braveQ.length + clause.length > 400) break;
  braveQ += clause;
}
assert.ok(braveQ.length <= 400);
for (const d of ["eia.gov", "opec.org", "tradingeconomics.com", "oilprice.com"]) {
  assert.ok(braveQ.includes("site:" + d), `${d} truncated from Brave query`);
}

// 4. Live price data alone can answer (no "No search results" fallback)
const live = [{
  url: "https://www.eia.gov/todayinenergy/prices.php",
  fetchedAt: new Date().toISOString(),
  content: "Brent crude oil spot price",
  extracted: { date: "Today", prices: [{ label: "Brent", value: "$82.10" }] },
}];
const prompt = buildAskEnergyPrompt("oil price", [], "English", live);
assert.ok(!prompt.user.includes("No search results were found"));
assert.ok(prompt.user.includes("LIVE-FETCHED PRICE DATA"));
assert.ok(prompt.user.includes("$82.10"));
assert.equal(prompt.noResultsMessage.length > 0, true);

// 5. No results and no live data still falls back cleanly
const emptyPrompt = buildAskEnergyPrompt("random topic", [], "English", []);
assert.ok(emptyPrompt.user.includes("No search results were found"));

// 6. Prompt budget: all 12 sources + exact prices kept, prose bounded
const budgetResults = Array.from({ length: 12 }, (_, i) => ({
  title: `Energy report ${i + 1} on Algeria Europe gas cooperation`,
  url: `https://example-${i}.org/reports/2026/energy-outlook`,
  domain: `example-${i}.org`,
  priority: 4,
  priorityGroup: "International Energy & Research Organizations",
  trusted: true,
  snippet: "Lorem ipsum dolor sit amet consectetur adipiscing elit. ".repeat(12),
}));
const budgetLive = [{
  url: "https://www.eia.gov/todayinenergy/prices.php",
  fetchedAt: new Date().toISOString(),
  content: "Live crude oil market text. ".repeat(80),
  extracted: { date: "Today", prices: [{ label: "Brent", value: "$90.39", change: "-2.4%" }] },
}];
const budgetPrompt = buildAskEnergyPrompt("oil price", budgetResults, "English", budgetLive);
assert.ok(budgetResults.every((r) => budgetPrompt.user.includes(r.url)), "all 12 sources must remain");
assert.ok(budgetPrompt.user.includes("$90.39") && budgetPrompt.user.includes("-2.4%"), "exact live prices must remain");
assert.ok(budgetPrompt.system.includes("NEVER calculate") && budgetPrompt.system.includes("Sources"), "guardrails preserved");
assert.ok(budgetPrompt.system.length < 3000, `system prompt too large: ${budgetPrompt.system.length}`);
assert.ok(budgetPrompt.user.length < 14000, `user prompt too large: ${budgetPrompt.user.length}`);

// 7. History budget drops oldest whole turns without truncating kept turns
const { limitHistoryChars } = await import(path.join(out, "history-limit.mjs"));
const longHistory = Array.from({ length: 10 }, (_, i) => ({
  role: i % 2 ? "assistant" : "user",
  content: `turn-${i} ` + "x".repeat(1990),
}));
const limited = limitHistoryChars(longHistory, 6000);
assert.ok(limited.length > 0 && limited.length < longHistory.length);
assert.ok(limited.reduce((n, h) => n + h.content.length, 0) <= 6000);
assert.ok(limited[limited.length - 1].content.startsWith("turn-9 "));
assert.equal(longHistory[9].content, limited[limited.length - 1].content, "kept turn must not be truncated");

// 8. Batched embeddings: one HTTP request for question + all results
const { rerankByEmbedding } = await import(path.join(out, "embed.mjs"));
const origFetch = globalThis.fetch;
const origKey = process.env.OPENAI_API_KEY;
let embedCalls = 0;
let embedInputs = 0;
process.env.OPENAI_API_KEY = "test-key";
globalThis.fetch = async (_url, init) => {
  embedCalls++;
  const body = JSON.parse(init.body);
  embedInputs = body.input.length;
  return new Response(JSON.stringify({
    data: body.input.map((_, i) => ({ index: i, embedding: i === 0 || i === 2 ? [1, 0] : [0, 1] })),
  }), { status: 200, headers: { "Content-Type": "application/json" } });
};
const ranked = await rerankByEmbedding("oil price", [
  { title: "low", snippet: "x", priority: 6 },
  { title: "high", snippet: "x", priority: 2 },
]);
assert.equal(embedCalls, 1, "embeddings must be batched into one request");
assert.equal(embedInputs, 3, "question + 2 results in one input array");
assert.equal(ranked[0].title, "high", "priority weighting still applies");

// 9. Clear ASCII English skips AI language call; ambiguous text still confirms
const { detectQuestionLanguage } = await import(path.join(out, "detect-language.mjs"));
let detectCalls = 0;
globalThis.fetch = async () => {
  detectCalls++;
  return new Response(JSON.stringify({ choices: [{ message: { content: "Italian" } }] }), {
    status: 200,
    headers: { "Content-Type": "application/json" },
  });
};
assert.equal(await detectQuestionLanguage("oil price"), "English");
assert.equal(detectCalls, 0, "plain English must not call detection LLM");
assert.equal(await detectQuestionLanguage("The role of energia in Algeria"), "Italian");
assert.equal(detectCalls, 1, "ambiguous unaccented text must still call detection LLM");
globalThis.fetch = origFetch;
if (origKey === undefined) delete process.env.OPENAI_API_KEY;
else process.env.OPENAI_API_KEY = origKey;

fs.rmSync(out, { recursive: true, force: true });
console.log("PASS: Ask Energy price intent, prompt budget, optimizations (9 groups)");
