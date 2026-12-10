import { getInitialSearchKeyword } from "./itemName";
import type { KeywordMemories } from "./types";

function normalizeName(name: string): string {
  return name.normalize("NFKC").trim().replace(/\s+/gu, " ");
}

export function initialKeyword(name: string, memories: KeywordMemories): string {
  const fallback = getInitialSearchKeyword(name);
  const key = normalizeName(fallback);
  return Object.hasOwn(memories, key) ? memories[key].searchKeyword : fallback;
}

export function rememberKeyword(
  memories: KeywordMemories,
  name: string,
  keyword: string,
  updatedAt: string,
): KeywordMemories {
  const normalizedName = normalizeName(getInitialSearchKeyword(name));
  const searchKeyword = keyword.trim();
  if (!normalizedName || !searchKeyword) return memories;
  if (Object.hasOwn(memories, normalizedName) && memories[normalizedName].searchKeyword === searchKeyword) return memories;

  return { ...memories, [normalizedName]: { normalizedName, searchKeyword, updatedAt } };
}
