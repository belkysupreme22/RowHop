import type { Model } from "@rowhop/contracts";
import { useEffect, useRef, useState } from "react";
import { Icon } from "../controls";
import { seatName } from "../schedule";
export function Preview({
  seats,
  sold,
  pinned,
  onPin,
}: {
  pinned: string;
  onPin?: (label: string) => void;
  seats: Model["Seat"][];
  sold: string[];
}) {
  const [choice, select] = useState(seats[Math.floor(seats.length / 2)]?.label);
  const [reference, pin] = useState(pinned);
  const [expanded, expand] = useState(false);
  const frame = useRef<HTMLIFrameElement>(null);
  const seat = seats.find((s) => s.label === choice)?.label ?? seats[0]?.label;
  const linked = reference && reference !== seat;
  function update() {
    frame.current?.contentWindow?.postMessage(
      { type: "seat", seat, reference, sold },
      location.origin,
    );
  }
  const soldIds = sold.join();
  useEffect(() => {
    frame.current?.contentWindow?.postMessage(
      { type: "seat", seat, reference, sold: soldIds.split(",") },
      location.origin,
    );
  }, [seat, reference, soldIds]);
  if (!seat) return null;
  const col = Number(seat.slice(1)) - 1;
  const x = (col - 7.5) * 0.79 + (col < 4 ? -0.98 : col >= 12 ? 0.98 : 0);
  const z = 4.9 + (seat.charCodeAt(0) - 65) * 1.16;
  return (
    <div className={expanded ? "preview enlarged" : "preview"}>
      <div className="bar">
        <b>{linked ? `${reference} / ${seat}` : "Your view"}</b>
        <button type="button" className="text" onClick={() => expand(!expanded)}>
          {expanded ? "Close" : "Expand"}
          <Icon name="expand" />
        </button>
      </div>
      <iframe
        title={onPin ? "Addis Arena seat view" : "Screen One seat view"}
        ref={frame}
        src={onPin ? "/stadium/view.html" : "/cinema/view.html"}
        onLoad={update}
        className={linked ? "split" : ""}
      />
      <div className="bar">
        <h3>{seatName(seat)}</h3>
        {(seats.length > 1 || reference) && (
          <button
            className="text"
            type="button"
            onClick={() => {
              if (reference) {
                pin("");
                onPin?.("");
              } else {
                pin(seat);
                select(seats.find((s) => s.label !== seat)?.label ?? seat);
              }
            }}
          >
            {reference ? "End comparison" : "Compare"}
          </button>
        )}
      </div>
      {onPin ? (
        !reference && (
          <button type="button" className="text" onClick={() => onPin(seat)}>
            Pin &amp; change section
          </button>
        )
      ) : (
        <p>
          {Math.hypot(x, z).toFixed(1)} m from screen ·{" "}
          {Math.round((Math.atan2(Math.abs(x), z) * 180) / Math.PI)}° off centre
        </p>
      )}
      <div className="pills">
        {seats.map((s) => (
          <button
            type="button"
            key={s.id}
            disabled={s.label === reference}
            aria-pressed={s.label === seat}
            onClick={() => select(s.label)}
          >
            {s.label}
            {s.label === reference ? " · pinned" : ""}
          </button>
        ))}
      </div>
      <p>
        {linked ? "Drag to turn both views together." : "Drag to look around. Pinch to zoom."}{" "}
        Simulated sightline.
      </p>
    </div>
  );
}
