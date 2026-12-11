const QUANTITY_SUFFIX = /^\d+(?:\.\d+)?\s*(?:個|本|袋|パック|箱|枚|缶|瓶|玉|束|切れ|丁|片|株|房|粒|尾|杯|合|人分|mg|g|kg|mL|L|cc)$/i;

function productBeforeQuantity(name: string, separator: number, length: number): string {
  const suffix = name.slice(separator + length).normalize("NFKC").trim();
  return QUANTITY_SUFFIX.test(suffix) ? name.slice(0, separator).trimEnd() : "";
}

export function getColonDelimitedKeyword(name: string): string {
  const separator = name.search(/[:：]/);
  return separator < 0 ? name : productBeforeQuantity(name, separator, 1) || name;
}

export function getInitialSearchKeyword(name: string): string {
  const colonKeyword = getColonDelimitedKeyword(name);
  if (colonKeyword !== name) return colonKeyword;

  for (const separator of name.matchAll(/ {2,}|\u3000{2,}/g)) {
    const product = productBeforeQuantity(name, separator.index, separator[0].length);
    if (product) return product;
  }
  return name;
}
