import type { Model } from "@rowhop/contracts";
import { useState } from "react";
import { Icon } from "../controls";
import { day, money, time } from "../schedule";

type Show = Model["Show"];
export function Sessions({
  shows,
  current,
  choose,
}: {
  shows: Show[];
  current: Show;
  choose: (s: Show) => void;
}) {
  const dates = [...new Set(shows.map(day))];
  return (
    <div className="sessions">
      <h2>
        Showtimes <small>Addis Ababa</small>
      </h2>
      <div className="days">
        {dates.map((date) => {
          const options = shows.filter((s) => day(s) === date);
          const [weekday, n, month] = date.replace(",", "").split(" ");
          return (
            <button
              type="button"
              key={date}
              aria-pressed={date === day(current)}
              onClick={() => choose(options.find((s) => time(s) === time(current)) ?? options[0])}
            >
              <b>{n}</b>
              {weekday} {month}
            </button>
          );
        })}
      </div>
      <div className="pills">
        {shows
          .filter((s) => day(s) === day(current))
          .map((s) => (
            <button
              key={s.id}
              type="button"
              aria-pressed={s.id === current.id}
              onClick={() => choose(s)}
            >
              {time(s)}
            </button>
          ))}
      </div>
    </div>
  );
}
type Seat = Model["Seat"];
export function MapView({
  seats,
  selected,
  pick,
}: {
  seats: Seat[];
  selected: string[];
  pick: (id: string) => void;
}) {
  const [all, expand] = useState(false);
  const [list, showList] = useState(false);
  return (
    <div className="map">
      <div className="bar">
        <button className="text" type="button" onClick={() => showList(!list)}>
          {list ? "Seat map" : "Seat list"}
        </button>
        {!list && (
          <button type="button" className="text" onClick={() => expand(!all)}>
            {all ? "Centre rows" : "Full map"} <Icon name="expand" />
          </button>
        )}
      </div>
      {list ? (
        <div className="seatlist">
          {seats
            .filter((s) => s.status === "available")
            .map((s) => (
              <button
                type="button"
                key={s.id}
                aria-pressed={selected.includes(s.id)}
                onClick={() => pick(s.id)}
              >
                {s.label} · {money(s.priceMinor)}
              </button>
            ))}
        </div>
      ) : (
        <>
          <svg className="screen" viewBox="0 0 300 55" aria-hidden="true">
            <defs>
              <linearGradient id="glow" x2="0" y2="1">
                <stop stopColor="white" stopOpacity=".16" />
                <stop offset="1" stopColor="white" stopOpacity="0" />
              </linearGradient>
            </defs>
            <path d="M6 30Q150 -15 294 30L264 55H36Z" fill="url(#glow)" />
            <path
              d="M6 30Q150 -15 294 30"
              stroke="white"
              strokeWidth="3"
              fill="none"
              strokeLinecap="round"
            />
          </svg>
          <div className={all ? "chairmap full" : "chairmap"}>
            {Array.from(all ? "ABCDEFGHIJ" : "CDEFGH").map((row) => (
              <div key={row} className="seatrow">
                <small>{row}</small>
                {seats
                  .filter(
                    (s) =>
                      s.label[0] === row &&
                      (all || (+s.label.slice(1) >= 5 && +s.label.slice(1) <= 12)),
                  )
                  .map((s) => {
                    const chosen = selected.includes(s.id);
                    return (
                      <button
                        type="button"
                        key={s.id}
                        aria-label={`Row ${s.label[0]} · Seat ${s.label.slice(1)} · ${s.status}`}
                        disabled={s.status !== "available"}
                        aria-pressed={chosen}
                        onClick={() => pick(s.id)}
                      >
                        <span>{s.label.slice(1)}</span>
                      </button>
                    );
                  })}
              </div>
            ))}
          </div>
          <div className="legend">
            <span>Open</span>
            <span>Taken</span>
            <span>Yours</span>
          </div>
        </>
      )}
    </div>
  );
}
