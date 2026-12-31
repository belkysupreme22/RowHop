export function readDraft(): { eventId: string; party: number; preference: string } | null {
  try {
    const value = JSON.parse(sessionStorage.getItem("draft") ?? "null");
    if (
      /^[a-f0-9-]{36}$/.test(value?.eventId) &&
      Number.isInteger(value.party) &&
      value.party >= 1 &&
      value.party <= 6 &&
      ["centre", "aisle", "value"].includes(value.preference)
    )
      return value;
  } catch {}
  return null;
}
