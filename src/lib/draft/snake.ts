/** Snake draft order helpers (1→N, N→1 each round). */

export function snakeSlot(memberCount: number, pickNumber: number): number {
  const round = Math.ceil(pickNumber / memberCount);
  const posInRound = ((pickNumber - 1) % memberCount) + 1;
  if (round % 2 === 1) return posInRound;
  return memberCount - posInRound + 1;
}

export function totalDraftPicks(memberCount: number): number {
  return memberCount * 22;
}

export function pickMeta(memberCount: number, pickNumber: number) {
  return {
    round: Math.ceil(pickNumber / memberCount),
    slot: snakeSlot(memberCount, pickNumber),
  };
}
