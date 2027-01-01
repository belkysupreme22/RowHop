import { client, type Model } from "@rowhop/contracts";
import { useState } from "react";
import { money, seatName } from "../schedule";

export function Move({
  member,
  plan,
  edit,
}: {
  member: Model["Member"];
  plan: Model["Plan"];
  edit: (change: Model["Change"]) => void;
}) {
  const [options, set] = useState<Model["Seat"][]>();
  const [loading, load] = useState(false);
  const [error, fail] = useState(false);
  async function find() {
    if (options) {
      set(undefined);
      return;
    }
    load(true);
    fail(false);
    try {
      const api = client();
      const path = { performanceId: plan.performanceId };
      let { data } = await api.GET("/performances/{performanceId}/inventory", { params: { path } });
      if (!data) throw Error();
      if (!data.seats.length) {
        const sectionId = data.sections.find((s) => s.label === member.label?.split("-")[0])?.id;
        if (!sectionId) throw Error();
        const result = await api.GET("/performances/{performanceId}/inventory", {
          params: { path, query: { sectionId } },
        });
        if (!result.data) throw Error();
        data = result.data;
      }
      const seats = data.seats;
      const index = seats.findIndex((s) => s.id === member.seatId);
      const occupied = new Set(plan.members.filter((m) => m.id !== member.id).map((m) => m.seatId));
      set(
        seats
          .map((s, i) => ({ s, distance: Math.abs(index - i) }))
          .filter(
            ({ s }) =>
              s.status === "available" &&
              !occupied.has(s.id) &&
              (s.id !== member.seatId || s.priceMinor !== member.priceMinor),
          )
          .sort((a, b) => a.distance - b.distance)
          .slice(0, 6)
          .map(({ s }) => s),
      );
    } catch {
      fail(true);
    } finally {
      load(false);
    }
  }
  return (
    <>
      <button type="button" className="text" disabled={loading} onClick={find}>
        {options ? "Close alternatives" : "Change seat"}
      </button>
      {error && <p role="alert">Couldn’t check the latest seats. Try again.</p>}
      {options && (
        <>
          <p>
            {options.length
              ? member.role === "friend"
                ? "Choose a new seat. Only this guest will need to reply again."
                : "Choose a new seat. Other replies stay in place."
              : "No alternatives in this section."}
          </p>
          {options.map((s) => (
            <button
              type="button"
              className="alternative"
              key={s.id}
              onClick={() => {
                set(undefined);
                edit({ action: "reassign", seatId: s.id });
              }}
            >
              {seatName(s.label)} · {money(s.priceMinor)}
            </button>
          ))}
        </>
      )}
    </>
  );
}
