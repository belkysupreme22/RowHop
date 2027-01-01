import { Link } from "@farm.js/core";
import { client, type Model } from "@rowhop/contracts";
import { useEffect, useState } from "react";
import { day, money, seatName, time } from "../schedule";
export function Receipt({ hold, show }: { hold: Model["Hold"]; show?: Model["Show"] }) {
  const football = hold.lines?.[0]?.label.includes("-");
  const [seconds, tick] = useState(
    Math.ceil((Date.parse(hold.expiresAt) - Date.parse(hold.serverTime)) / 1000),
  );
  const [busy, working] = useState(false);
  const [orderId, link] = useState(hold.orderId);
  const [error, flag] = useState(false);
  const [state, change] = useState(hold.state);
  useEffect(() => {
    let end = performance.now() + Date.parse(hold.expiresAt) - Date.parse(hold.serverTime);
    function update() {
      tick(Math.max(0, Math.ceil((end - performance.now()) / 1000)));
    }
    async function check() {
      const result = await client()
        .GET("/holds/{holdId}", { params: { path: { holdId: hold.id } } })
        .catch(() => null);
      if (result?.data) {
        change(result.data.state);
        link(result.data.orderId);
        end =
          performance.now() +
          Date.parse(result.data.expiresAt) -
          Date.parse(result.data.serverTime);
        update();
      }
    }
    update();
    const timer = setInterval(update, 500);
    const refresh = setInterval(check, 10000);
    window.addEventListener("focus", check);
    return () => {
      clearInterval(timer);
      clearInterval(refresh);
      window.removeEventListener("focus", check);
    };
  }, [hold]);
  async function checkout() {
    if (busy) return;
    working(true);
    const result = await client()
      .POST("/orders", {
        params: { header: { "Idempotency-Key": hold.id } },
        body: { holdId: hold.id, acceptedTermsRevision: hold.termsRevision ?? 1 },
      })
      .catch(() => null);
    if (result?.data) location.assign(`/orders?id=${result.data.id}`);
    else {
      flag(true);
      working(false);
    }
  }
  async function release() {
    const result = await client()
      .DELETE("/holds/{holdId}", {
        params: { path: { holdId: hold.id }, header: { "Idempotency-Key": crypto.randomUUID() } },
      })
      .catch(() => null);
    if (result?.response.ok) change("released");
    else flag(true);
  }
  const active = state === "active" && seconds > 0;
  return (
    <section className="receipt">
      <small>{football ? "Addis Arena" : "Screen One · 2D · English"}</small>
      <h1>{football ? "Addis Derby" : "Umbra"}</h1>
      {show && (
        <p>
          {day(show)} · {time(show)}
        </p>
      )}
      <h3>
        {active
          ? `Seats held for ${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`
          : state === "consumed"
            ? "Booking confirmed"
            : state === "released"
              ? "Seats released"
              : "Hold expired"}
      </h3>
      {hold.lines?.map((s) => (
        <div className="row" key={s.seatId}>
          {seatName(s.label)} <b>{money(s.priceMinor)}</b>
        </div>
      ))}
      <div className="row">
        <b>Total</b>
        <b>{money(hold.lines?.reduce((n, s) => n + s.priceMinor, 0) ?? 0)}</b>
      </div>
      <p>
        Sandbox only · No real payment. Continuing accepts the current price and five-minute hold
        limit.
      </p>
      {orderId ? (
        <a href={`/orders?id=${orderId}`} className="primary">
          View order
        </a>
      ) : (
        active && (
          <button type="button" className="primary" disabled={busy} onClick={checkout}>
            Continue to checkout
          </button>
        )
      )}
      {orderId ? (
        <a className="draft" href="/tickets">
          My tickets
        </a>
      ) : active ? (
        <>
          <Link href="/tickets" className="draft">
            My tickets
          </Link>
          <button type="button" disabled={busy} className="draft" onClick={release}>
            Release seats
          </button>
        </>
      ) : (
        <a href={football ? "/seats?event=football" : "/seats"} className="primary">
          Choose seats again
        </a>
      )}
      {error && (
        <p role="alert">
          Couldn’t update the reservation. Check your order or refresh before retrying.
        </p>
      )}
    </section>
  );
}
