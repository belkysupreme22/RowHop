import { client, type Model } from "@rowhop/contracts";
export const derbyId = "10000000-0000-4000-8000-000000000002";
export function seatName(label: string) {
  const [section, row, seat] = label.split("-");
  return seat
    ? `Section ${section} · Row ${row} · Seat ${seat}`
    : `Row ${label[0]} · Seat ${label.slice(1)}`;
}
export const cinemaId = "10000000-0000-4000-8000-000000000001";
export const format = (date: string, options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat("en-GB", { timeZone: "Africa/Addis_Ababa", ...options }).format(
    new Date(date),
  );
export const day = (show: Model["Show"]) =>
  format(show.startsAt, { weekday: "short", day: "numeric", month: "short" });
export const time = (show: Model["Show"]) =>
  format(show.startsAt, { hour: "2-digit", minute: "2-digit" });
export const money = (minor: number) => `ETB ${(minor / 100).toLocaleString("en-US")}`;
export async function screenings(eventId = cinemaId) {
  const result = await client().GET("/events/{eventId}/performances", {
    params: { path: { eventId } },
  });
  if (!result.data) throw Error("Sessions unavailable");
  return result.data;
}
