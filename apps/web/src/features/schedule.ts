import { client, type Model } from "@rowhop/contracts";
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
export async function screenings() {
  const result = await client().GET("/events/{eventId}/performances", {
    params: { path: { eventId: cinemaId } },
  });
  if (!result.data) throw Error("Sessions unavailable");
  return result.data;
}
