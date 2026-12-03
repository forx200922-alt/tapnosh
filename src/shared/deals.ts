export function isDealLive(deal: { active: boolean; startsOn: string; endsOn: string }, today: string): boolean {
  return deal.active && deal.startsOn <= today && today <= deal.endsOn;
}

export type DealWindow = { startsOn: string; endsOn: string };

/** Returns true only when adding the candidate would create an eleventh concurrent live deal. */
export function exceedsLiveDealLimit(existing: readonly DealWindow[], candidate: DealWindow, limit = 10): boolean {
  const dates = new Set<string>([candidate.startsOn, candidate.endsOn]);
  for (const deal of existing) {
    if (deal.endsOn < candidate.startsOn || deal.startsOn > candidate.endsOn) continue;
    dates.add(deal.startsOn > candidate.startsOn ? deal.startsOn : candidate.startsOn);
    dates.add(deal.endsOn < candidate.endsOn ? deal.endsOn : candidate.endsOn);
  }
  for (const date of dates) {
    if (date < candidate.startsOn || date > candidate.endsOn) continue;
    const concurrent = existing.filter((deal) => deal.startsOn <= date && date <= deal.endsOn).length + 1;
    if (concurrent > limit) return true;
  }
  return false;
}
