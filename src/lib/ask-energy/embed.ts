/**
 * Embedding utility using OpenAI text-embedding-3-small.
 *
 * Used to re-rank trusted search results by semantic similarity to the user question,
 * with a priority-group weighting multiplier to ensure higher-priority sources
 * (Algerian official, European institutions, international organizations) are
 * favored over lower-priority sources (news agencies, general media).
 *
 * Model: text-embedding-3-small (default)
 * Produces 1536-dimensional normalized embeddings.
 */

/**
 * Priority weight multiplier per priority group.
 * Higher-priority sources get a stronger boost in semantic ranking.
 *
 * Priority 1 (Government domains):    1.30x boost
 * Priority 2 (Algerian official):     1.25x boost
 * Priority 3 (European institutions): 1.20x boost
 * Priority 4 (International orgs):    1.15x boost
 * Priority 5 (News agencies):         1.00x (neutral)
 * Priority 6 (Other media/analytical):0.90x (slight penalty)
 */
const PRIORITY_WEIGHT: Record<number, number> = {
  1: 1.30,
  2: 1.25,
  3: 1.20,
  4: 1.15,
  5: 1.00,
  6: 0.90,
};

function getEmbeddingModel(): string {
  return process.env.OPENAI_EMBEDDING_MODEL ?? "text-embedding-3-small";
}

/**
 * Get embedding vectors for multiple texts in one request.
 * Returns null entries on failure or missing vectors.
 */
export async function embedTexts(texts: string[]): Promise<(number[] | null)[]> {
  const apiKey = process.env.OPENAI_API_KEY;
  const baseUrl = process.env.OPENAI_BASE_URL ?? "https://api.openai.com/v1";

  if (!apiKey || texts.length === 0) return texts.map(() => null);

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 8_000);

  try {
    const response = await fetch(`${baseUrl}/embeddings`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: getEmbeddingModel(),
        input: texts.map((text) => text.slice(0, 2048)),
      }),
      signal: controller.signal,
    });

    if (!response.ok) return texts.map(() => null);

    const data = await response.json() as {
      data?: { index?: number; embedding?: number[] }[];
    };
    const vectors = data.data ?? [];
    return texts.map((_, i) => {
      const entry = vectors.find((v) => (v.index ?? i) === i);
      return Array.isArray(entry?.embedding) && entry.embedding.length > 0
        ? entry.embedding
        : null;
    });
  } catch {
    return texts.map(() => null);
  } finally {
    clearTimeout(timeoutId);
  }
}

/**
 * Get a single embedding vector for a text.
 * Returns null if the API is unavailable.
 */
export async function embedText(text: string): Promise<number[] | null> {
  const [vector] = await embedTexts([text]);
  return vector;
}

/**
 * Cosine similarity between two vectors.
 */
function cosineSimilarity(a: number[], b: number[]): number {
  if (a.length !== b.length) return 0;

  let dot = 0;
  let normA = 0;
  let normB = 0;

  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }

  const denom = Math.sqrt(normA) * Math.sqrt(normB);
  return denom === 0 ? 0 : dot / denom;
}

export interface RankableResult {
  title: string;
  snippet?: string;
  summary?: string;
  priority?: number;
}

/** Category-specific priority boost (priority → multiplier). Applied on top of base weight. */
export type CategoryBoost = Partial<Record<number, number>>;

/**
 * Embed the question and each result's text, then return results sorted
 * by a combined score: (cosineSimilarity * priorityWeight * categoryBoost).
 *
 * Higher-priority institutional sources get a score multiplier, preventing
 * news agencies and general media from dominating purely on semantic match.
 *
 * When a categoryBoost is provided, it multiplies the base weight for
 * matching priority groups — so a question about Algerian energy gets
 * Algerian government sources boosted even higher.
 *
 * Falls back to original order if embedding fails.
 */
export async function rerankByEmbedding<T extends RankableResult>(
  question: string,
  results: T[],
  categoryBoost?: CategoryBoost
): Promise<T[]> {
  if (results.length <= 1) return results;

  // Create text representations for each result
  const texts = results.map((r) => {
    const body = r.summary ?? r.snippet ?? r.title;
    return `${r.title} ${body}`.slice(0, 2048);
  });

  // Question + all results in one batched embedding request
  const embeddings = await embedTexts([question, ...texts]);
  const questionEmbedding = embeddings[0];
  if (!questionEmbedding) return results; // fallback: keep original order
  const resultEmbeddings = embeddings.slice(1);

  // Compute combined scores: semantic similarity × priority weight × category boost
  const scored = results.map((r, i) => {
    const semanticScore = resultEmbeddings[i]
      ? cosineSimilarity(questionEmbedding, resultEmbeddings[i])
      : 0;
    const priority = r.priority ?? 6;
    const baseWeight = PRIORITY_WEIGHT[priority] ?? 1.0;
    const catBoost = categoryBoost?.[priority] ?? 1.0;
    const weight = baseWeight * catBoost;
    return {
      result: r,
      // Combined score with priority weighting + category boost
      score: semanticScore * weight,
    };
  });

  // Sort by combined score descending
  scored.sort((a, b) => b.score - a.score);

  return scored.map((s) => s.result);
}
