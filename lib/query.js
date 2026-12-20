export function searchRegex(value) {
  const text = String(value ?? "").trim().replace(/^@/, "").slice(0, 100);
  return text ? { $regex: text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), $options: "i" } : null;
}

export function pageNumber(value) {
  return Math.max(1, Math.min(1_000_000, Math.trunc(Number(value)) || 1));
}
