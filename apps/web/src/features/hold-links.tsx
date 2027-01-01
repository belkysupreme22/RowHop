import { Link } from "@farm.js/core";
import { client, type Model } from "@rowhop/contracts";
import { useEffect, useState } from "react";
import { Icon } from "./controls";
export function HoldLinks() {
  const [holds, set] = useState<Model["Hold"][]>([]);
  useEffect(() => {
    function refresh() {
      client()
        .GET("/me/holds")
        .then((r) => set(r.data ?? []))
        .catch(() => set([]));
    }
    refresh();
    window.addEventListener("focus", refresh);
    const timer = setInterval(refresh, 30000);
    return () => {
      clearInterval(timer);
      window.removeEventListener("focus", refresh);
    };
  }, []);
  return (
    <>
      {holds
        .filter((h) => !h.orderId)
        .map((h) => (
          <Link
            className="heldlink"
            key={h.id}
            href={`/seats?${h.lines?.[0]?.label.includes("-") ? "event=football&" : ""}hold=${h.id}`}
          >
            <Icon name="ticket" /> Resume hold · {h.seatIds.length}{" "}
            {h.seatIds.length === 1 ? "seat" : "seats"}
            <Icon name="next" />
          </Link>
        ))}
    </>
  );
}
