export function calculateSplit(total: number, tipPercent: number, people: number): { each: number; totalWithTip: number } {
  if (!Number.isFinite(total) || total < 0 || !Number.isInteger(tipPercent) || tipPercent < 0 || !Number.isInteger(people) || people < 1 || people > 20) {
    throw new RangeError("Invalid split bill input");
  }
  const totalWithTip = Math.ceil(total * (1 + tipPercent / 100));
  return { each: Math.ceil(totalWithTip / people), totalWithTip };
}
