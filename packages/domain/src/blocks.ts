type Seat = { label: string; id: string; status: string; priceMinor: number };
export function options(seats: Seat[], size: number) {
  const blocks = [];
  const capacities = new Map<string, number>();
  for (const seat of seats) {
    const row = seat.label.slice(0, seat.label.lastIndexOf("-"));
    if (seat.label.includes("-")) capacities.set(row, (capacities.get(row) ?? 0) + 1);
  }
  for (let i = 0; i + size <= seats.length; i++) {
    const group = seats.slice(i, i + size);
    const first = group[0].label;
    const stadium = first.includes("-");
    const prefix = stadium ? first.slice(0, first.lastIndexOf("-") + 1) : first[0];
    const start = Number(first.slice(prefix.length)),
      end = start + size - 1;
    if (!stadium && [4, 12].some((aisle) => start <= aisle && end > aisle)) continue;
    if (group.some((s, j) => s.status !== "available" || s.label !== prefix + (start + j)))
      continue;
    const capacity = capacities.get(prefix.slice(0, -1)) ?? 16;
    const distance = stadium
      ? Math.abs(Number(first.split("-")[1]) - 9)
      : Math.abs(first.charCodeAt(0) - 70);
    // Aim just right of halfway in the south upper stand (213/9/18–20).
    const target = stadium && first.startsWith("213-") ? 19 : (capacity + 1) / 2;
    const score = distance * 2 + Math.abs((start + end) / 2 - target);
    blocks.push({
      score,
      aisle: stadium
        ? start === 1 || end === capacity
        : [1, 5, 13].includes(start) || [4, 12, 16].includes(end),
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
