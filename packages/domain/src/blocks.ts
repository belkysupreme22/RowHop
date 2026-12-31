type Seat = { label: string; id: string; status: string; priceMinor: number };
export function options(seats: Seat[], size: number) {
  const blocks = [];
  for (let i = 0; i + size <= seats.length; i++) {
    const group = seats.slice(i, i + size);
    const first = group[0].label;
    const start = Number(first.slice(1));
    const end = start + size - 1;
    if ([4, 12].some((aisle) => start <= aisle && end > aisle)) continue;
    if (group.some((s, j) => s.status !== "available" || s.label !== first[0] + (start + j)))
      continue;
    const score = Math.abs(first.charCodeAt(0) - 70) * 2 + Math.abs((start + end) / 2 - 8.5);
    blocks.push({
      score,
      aisle: [1, 5, 13].includes(start) || [4, 12, 16].includes(end),
      seatIds: group.map((s) => s.id),
      totalMinor: group.reduce((n, s) => n + s.priceMinor, 0),
    });
  }
  blocks.sort((a, b) => a.score - b.score);
  const choices = [];
  for (const reason of ["central", "aisle", "value"] as const) {
    const best =
      reason === "value"
        ? blocks.slice().sort((a, b) => a.totalMinor - b.totalMinor)[0]
        : blocks.find((b) => reason === "central" || b.aisle);
    if (best)
      choices.push({
        seatIds: best.seatIds,
        totalMinor: best.totalMinor,
        feeMinor: 0,
        currency: "ETB" as const,
        reason,
      });
  }
  return choices;
}
