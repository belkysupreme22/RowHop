import type { Model } from "@rowhop/contracts";

import { money, seatName } from "../schedule";

function slot(section: number) {
  const n = section % 100;
  if (n <= 6) return [n + 1, 1];
  if (n <= 10) return [7, n - 5];
  if (n <= 16) return [17 - n, 5];
  return [1, 21 - n];
}

export function StadiumMap({
  browsing,
  browse,
  snapshot,
  selected,
  pick,
  change,
}: {
  browsing: string;
  browse: (row: string) => void;
  snapshot: Model["Snapshot"];
  selected: string[];
  pick: (id: string) => void;
  change: (id: string) => void;
}) {
  const { sections, seats } = snapshot;
  const current = sections.find((s) => s.id === seats[0]?.sectionId);
  const recommended = seats.find((s) => selected.includes(s.id))?.label.split("-")[1];

  const row = browsing || recommended || "9";
  if (!current) return <p>Section unavailable</p>;
  const tier = current.label[0];
  const tierSections = sections.filter((s) => s.label[0] === tier);
  const lowest = Math.min(...tierSections.map((s) => s.fromMinor));
  const rows = [...new Set(seats.map((s) => s.label.split("-")[1]))];
  return (
    <>
      <div className="pills">
        {["1", "2"].map((t) => (
          <button
            type="button"
            key={t}
            aria-pressed={tier === t}
            onClick={() => {
              const next = sections.find((s) => s.label === t + current.label.slice(1));
              if (next) change(next.id);
            }}
          >
            {t === "1" ? "Lower" : "Upper"} tier
          </button>
        ))}
      </div>
      <div className="arena">
        <svg
          role="img"
          aria-label="Pitch, north at top"
          viewBox="0 0 200 100"
          fill="none"
          stroke="#9cbca8"
        >
          <title>Pitch</title>
          <rect x="3" y="3" width="194" height="94" />
          <circle cx="100" cy="50" r="15" />
          <path d="M100 3v94M3 22h28v56H3M197 22h-28v56h28M3 37h10v26H3M197 37h-10v26h10" />
        </svg>
        {tierSections.map((s) => {
          const [gridColumn, gridRow] = slot(Number(s.label));
          return (
            <button
              type="button"
              key={s.id}
              style={{ gridColumn, gridRow }}
              data-value={s.fromMinor === lowest}
              aria-label={`Section ${s.label} · ${s.available} open · ${money(s.fromMinor)}`}
              aria-pressed={s.id === current.id}
              disabled={!s.available}
              onClick={() => change(s.id)}
            >
              {s.label}
            </button>
          );
        })}
      </div>
      <div className="rates">
        <span>From {money(lowest)}</span>
        <span>{money(Math.max(...tierSections.map((s) => s.fromMinor)))}</span>
      </div>
      <div className="bar">
        <h2>Section {current.label}</h2>
        <small>
          {current.available} open · {money(current.fromMinor)} each
        </small>
      </div>
      <div className="row-picker">
        {rows.map((r) => (
          <button
            key={r}
            type="button"
            aria-label={`Row ${r}`}
            aria-pressed={r === row}
            onClick={() => browse(r)}
          >
            {r}
          </button>
        ))}
      </div>
      <div className="bar">
        <b>Row {row}</b>
        <div className="legend">
          <span>Open</span>
          <span>Taken</span>
          <span>Yours</span>
        </div>
      </div>
      <div className="seatrow arena-seats">
        {seats
          .filter((s) => s.label.split("-")[1] === row)
          .map((s) => (
            <button
              type="button"
              key={s.id}
              aria-label={`${seatName(s.label)} · ${s.status}`}
              disabled={s.status !== "available"}
              aria-pressed={selected.includes(s.id)}
              onClick={() => pick(s.id)}
            >
              <span>{s.label.split("-")[2]}</span>
            </button>
          ))}
      </div>
    </>
  );
}
