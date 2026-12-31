import { client, type Model } from "@rowhop/contracts";
import { useEffect, useState } from "react";

const api = client();
export function useInventory(performanceId: string, size: number, sectionId?: string) {
  const [inventory, set] = useState<Model["Snapshot"]>();
  const [choices, suggest] = useState<Model["Option"][]>([]);
  const [stale, flag] = useState(false);
  useEffect(() => {
    if (!performanceId) return;
    let source: EventSource | undefined;
    const controller = new AbortController();
    const { signal } = controller;
    let latest = 0;
    async function refresh() {
      const request = ++latest;
      const params = { path: { performanceId }, query: { sectionId } };
      try {
        const [result, recommendations] = await Promise.all([
          api.GET("/performances/{performanceId}/inventory", { params, signal }),
          api.GET("/performances/{performanceId}/recommendations", {
            params: { ...params, query: { partySize: size, sectionId } },
            signal,
          }),
        ]);
        if (signal.aborted || request !== latest) return;
        if (!result.data) throw Error();
        const snapshot = result.data;
        set(snapshot);
        suggest(recommendations.data ?? []);
        flag(false);
        if (!source) {
          source = new EventSource(
            `/api/v1/performances/${performanceId}/stream?after=${snapshot.revision}`,
          );
          source.addEventListener("inventory", refresh);
          source.onerror = () => flag(true);
          source.onopen = () => {
            if (!signal.aborted) flag(false);
          };
        }
      } catch {
        if (!signal.aborted) flag(true);
      }
    }
    refresh();
    const timer = setInterval(refresh, 15000);
    window.addEventListener("focus", refresh);
    return () => {
      controller.abort();
      source?.close();
      clearInterval(timer);
      window.removeEventListener("focus", refresh);
    };
  }, [performanceId, size, sectionId]);
  return {
    snapshot:
      inventory?.performanceId === performanceId &&
      (!sectionId || inventory.seats[0]?.sectionId === sectionId)
        ? inventory
        : undefined,
    choices,
    stale,
  };
}
