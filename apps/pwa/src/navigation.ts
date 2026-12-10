type NavigationResult = "requested" | "not-saved" | "rejected";

export async function openAfterSave(
  save: () => Promise<boolean> | undefined,
  open: () => boolean | Promise<boolean>,
): Promise<NavigationResult> {
  try {
    if (!await save()) return "not-saved";
  } catch {
    return "not-saved";
  }
  try {
    return await open() ? "requested" : "rejected";
  } catch {
    return "rejected";
  }
}
