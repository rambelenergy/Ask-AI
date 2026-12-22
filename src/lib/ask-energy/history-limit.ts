export interface HistoryTurn {
  role: "user" | "assistant";
  content: string;
}

/** Keep most recent whole turns within maxChars; never truncate a kept turn. */
export function limitHistoryChars(turns: HistoryTurn[], maxChars: number): HistoryTurn[] {
  const kept: HistoryTurn[] = [];
  let total = 0;
  for (let i = turns.length - 1; i >= 0; i--) {
    if (total + turns[i].content.length > maxChars) break;
    kept.unshift(turns[i]);
    total += turns[i].content.length;
  }
  return kept;
}
