const QUANTITY_SUFFIX = /^\d+(?:\.\d+)?\s*(?:個|本|袋|パック|箱|枚|缶|瓶|玉|束|切れ|丁|片|株|房|粒|尾|杯|合|人分|mg|g|kg|mL|L|cc)$/i;

export function getInitialSearchKeyword(name: string): string {
  const separator = name.search(/[:：]/);
  if (separator < 0) return name;

  const product = name.slice(0, separator).trimEnd();
  const suffix = name.slice(separator + 1).normalize("NFKC").trim();
  return product && QUANTITY_SUFFIX.test(suffix) ? product : name;
}
