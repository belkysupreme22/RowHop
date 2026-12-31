// Metres. Section numbers run clockwise from the north-west touchline.
// A single parametrisation drives the venue, the plan and both eye positions.
export const sections = 20,
  rows = 18;
export const radius = (tier: number, r: number) => (tier ? 24 : 10.5) + 0.84 * r;
export const floor = (tier: number, r: number) =>
  tier ? 10.35 + 0.435 * r + 0.002 * r * r : 0.95 + 0.315 * r + 0.0025 * r * r;
export const corner = (s: number) => [5, 9, 15, 19].includes(s);
export const label = (s: number) =>
  [
    "North",
    "North",
    "North",
    "North",
    "North",
    "North east",
    "East",
    "East",
    "East",
    "South east",
    "South",
    "South",
    "South",
    "South",
    "South",
    "South west",
    "West",
    "West",
    "West",
    "North west",
  ][s];
export function edge(s: number, t: number, d: number) {
  if (corner(s)) {
    const a = (([5, 9, 15, 19].indexOf(s) - 1 + t) * Math.PI) / 2;
    return [
      (s < 10 ? 52 : -52) + d * Math.cos(a),
      (s === 5 || s === 19 ? -33 : 33) + d * Math.sin(a),
    ];
  }
  if (s < 5) return [-52 + 20.8 * (s + t), -33 - d];
  if (s < 9) return [52 + d, -33 + 22 * (s - 6 + t)];
  if (s < 15) return [52 - 20.8 * (s - 10 + t), 33 + d];
  return [-52 - d, 33 - 22 * (s - 16 + t)];
}
export const capacity = (s: number, tier: number, r: number) =>
  corner(s)
    ? Math.floor(((radius(tier, r) * Math.PI) / 2 - 2) / 0.56)
    : s < 5 || (s >= 10 && s < 15)
      ? 34
      : 36;
export function position(s: number, tier: number, r: number, i: number) {
  const n = capacity(s, tier, r),
    d = radius(tier, r);
  const gap = corner(s) ? 1 / ((d * Math.PI) / 2) : 0.047;
  const t = gap + ((i + 0.5 + (r % 2 ? 0.23 : -0.23)) / n) * (1 - 2 * gap);
  const [x, z] = edge(s, t, d);
  const [nx, nz] = edge(s, t, d + 1);
  const block = 101 + tier * 100 + s;
  return {
    s,
    tier,
    r,
    i,
    x,
    z,
    y: floor(tier, r),
    heading: Math.atan2(nx - x, nz - z),
    block,
    id: [block, r + 1, i + 1].join("-"),
    price: (tier ? 450 : 650) + ([1, 2, 3, 11, 12, 13].includes(s) ? 350 : 0),
  };
}
export const sold = ({ s, tier, r, i }: ReturnType<typeof position>) =>
  (s * 941 + tier * 89 + r * 137 + i * 13 + Math.floor(i / 3) * 11) % 101 < 22;
export const first = position(12, 1, 8, 16);

export const stadiumLayout = "10000000-0000-4000-8000-000000000040";
export function sectionId(block: number) {
  return `30000000-0000-4000-8000-${String(block).padStart(12, "0")}`;
}
export const blocks = Array.from({ length: 2 * sections }, (_, n) => {
  const s = n % sections,
    tier = Math.floor(n / sections);
  const seat = position(s, tier, 0, 0);
  return {
    block: seat.block,
    id: sectionId(seat.block),
    name: label(s),
    tier,
    s,
    priceMinor: seat.price * 100,
    counts: Array.from({ length: rows }, (_, r) => capacity(s, tier, r)),
  };
});
export function stadiumSeats() {
  return blocks.flatMap(({ s, tier, id, counts, priceMinor }) =>
    counts.flatMap((count, r) =>
      Array.from({ length: count }, (_, i) => {
        const seat = position(s, tier, r, i);
        return {
          section: id,
          label: seat.id,
          price: priceMinor,
          status: sold(seat) ? "sold" : "available",
          id:
            "40000000-0000-4000-8000-" +
            String(seat.block * 1000000 + (r + 1) * 1000 + i + 1).padStart(12, "0"),
        };
      }),
    ),
  );
}
