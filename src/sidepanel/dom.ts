export function element<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className = "",
  text = "",
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  node.className = className;
  node.textContent = text;
  return node;
}

export function button(text: string, action: () => void, style = ""): HTMLButtonElement {
  const node = element("button", style, text);
  node.type = "button";
  node.addEventListener("click", action);
  return node;
}

export function heading(text: string): HTMLHeadingElement {
  const node = element("h1", "screen-title", text);
  node.id = "screen-title";
  node.tabIndex = -1;
  return node;
}

export function inputField(labelText: string, input: HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement): HTMLLabelElement {
  const label = element("label", "field");
  label.append(element("span", "field-label", labelText), input);
  return label;
}

export function keywordInput(
  value: string,
  onInput: (keyword: string) => void,
  onCommit: (keyword: string) => void,
): HTMLInputElement {
  const input = element("input");
  input.value = value;
  const updateValidity = (): void => {
    input.setAttribute("aria-invalid", String(input.value.trim() === ""));
  };
  updateValidity();
  let committed = value;
  const commit = (): void => {
    if (input.value === committed) return;
    committed = input.value;
    onCommit(committed);
  };
  input.addEventListener("input", () => {
    updateValidity();
    onInput(input.value);
  });
  input.addEventListener("change", commit);
  input.addEventListener("keydown", (event) => {
    if (event.key === "Enter" && !event.isComposing) commit();
  });
  return input;
}
