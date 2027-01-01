"use client";

import { client, type Model } from "@rowhop/contracts";
import { useEffect, useRef, useState } from "react";
import { when } from "../groups/links";
import { money, seatName } from "../schedule";
import { Cancel } from "./cancel";
import { Status } from "./status";

const api = client();
type Order = Model["Order"];
const modes = {
  approve: "Approve",
  decline: "Decline",
  delayed: "Delay approval",
  mismatch: "Amount mismatch",
};
type Mode = keyof typeof modes;
export function Checkout() {
  const [order, set] = useState<Order>();
  const [mode, choose] = useState<Mode>("approve");
  const [busy, working] = useState(false);
  const [offline, flag] = useState(false);
  const [unknown, checking] = useState(false);
  const [denied, deny] = useState(false);
  const [seconds, tick] = useState(0);
  const [error, notice] = useState("");
  const inflight = useRef(false);
  const refresh = useRef(() => {});
  useEffect(() => {
    const orderId = new URLSearchParams(location.search).get("id") ?? "";
    let closed = false,
      n = 0,
      deadline = 0;
    async function read() {
      const seq = ++n;
      const result = await api
        .GET("/orders/{orderId}", { params: { path: { orderId } }, cache: "no-store" })
        .catch(() => null);
      if (closed || seq !== n) return;
      if (!result?.data) {
        if (result && [400, 401, 403, 404].includes(result.response.status)) deny(true);
        flag(true);
        return;
      }
      const o = result.data;
      deadline = performance.now() + Date.parse(o.expiresAt) - Date.parse(o.serverTime);
      tick(Math.max(0, Math.ceil((deadline - performance.now()) / 1000)));
      set(o);
      flag(false);
      if (!inflight.current) checking(false);
    }
    refresh.current = read;
    read();
    const timer = setInterval(() => {
      if (!document.hidden) read();
    }, 2000);
    const countdown = setInterval(
      () => tick(Math.max(0, Math.ceil((deadline - performance.now()) / 1000))),
      500,
    );
    window.addEventListener("focus", read);
    return () => {
      closed = true;
      clearInterval(timer);
      clearInterval(countdown);
      window.removeEventListener("focus", read);
    };
  }, []);
  async function release(o: Order) {
    if (inflight.current) return;
    inflight.current = true;
    working(true);
    const r = await api
      .DELETE("/holds/{holdId}", {
        params: { path: { holdId: o.holdId }, header: { "Idempotency-Key": o.id } },
      })
      .catch(() => null);
    if (!r?.response.ok) notice("Couldn’t release seats. Check payment status.");
    inflight.current = false;
    working(false);
    refresh.current();
  }
  async function pay(o: Order) {
    if (inflight.current) return;
    inflight.current = true;
    working(true);
    checking(true);
    notice("");
    // A lost response can be replayed safely. Tabs share the server revision guard.
    try {
      const storageKey = `payment-${o.id}-${o.revision}`;
      const stored = sessionStorage.getItem(storageKey);
      const key = stored ?? crypto.randomUUID();
      sessionStorage.setItem(storageKey, key);
      const result = await api.POST("/orders/{orderId}/attempts", {
        params: { path: { orderId: o.id }, header: { "Idempotency-Key": key } },
        body: { provider: "sandbox", revision: o.revision, scenario: mode },
      });
      if (!result.data)
        notice("Checkout changed. Review the current payment status before continuing.");
    } catch {
      notice("Connection interrupted. Checking the original payment.");
    } finally {
      inflight.current = false;
      working(false);
      choose("approve");
      refresh.current();
    }
  }
  if (denied)
    return (
      <section>
        <h1>Order unavailable</h1>
        <a href="/tickets" className="primary">
          Check your account
        </a>
      </section>
    );
  if (!order)
    return (
      <section role="status">
        {offline ? "Reconnecting to your order…" : "Checking your order…"}
      </section>
    );
  const confirmed = order.state === "confirmed";
  const pending = order.paymentState === "pending" || unknown;
  const declined = order.paymentState === "declined";
  const canPay =
    order.state === "awaiting_payment" &&
    seconds > 0 &&
    !pending &&
    order.refundState === "none" &&
    (declined || order.paymentState === "none");
  return (
    <div className="checkout">
      <a href="/tickets" className="back-wallet">
        ← My tickets
      </a>
      <div className="checkout-grid">
        <div>
          <small>RowHop · Sandbox</small>
          <h1>
            {confirmed
              ? "Booking confirmed"
              : order.state === "cancellation_pending"
                ? "Cancellation under review"
                : order.state === "cancelled"
                  ? "Booking cancelled"
                  : pending
                    ? "Checking payment"
                    : canPay
                      ? declined
                        ? "Payment declined"
                        : "Checkout"
                      : "Order status"}
          </h1>
          <div className="stub">
            <div className="event-head">
              <div
                className={order.lines[0].label.includes("-") ? "poster football" : "poster"}
                aria-hidden="true"
              />
              <div>
                <b>{order.eventTitle}</b>
                <p>{when(order.startsAt)}</p>
                <p>{order.lines[0].label.includes("-") ? "Addis Arena" : "Screen One"}</p>
              </div>
            </div>
            {order.lines.map((l) => (
              <div className="cost" key={l.seatId}>
                <span>{seatName(l.label)}</span>
                <b>{money(l.priceMinor)}</b>
              </div>
            ))}
            <div className="cost">
              <span>Booking fee</span>
              <b>{money(order.feeMinor)}</b>
            </div>
            <div className="cost total">
              <b>Total</b>
              <b>{money(order.totalMinor)}</b>
            </div>
          </div>
          <p>Order · {order.id.slice(0, 8).toUpperCase()}</p>
        </div>
        <div className="payment-panel">
          <Status order={order} seconds={seconds} />
          {offline && <p role="alert">Reconnecting. Payment is disabled while offline.</p>}
          {error && !confirmed && <p role="status">{error}</p>}
          {canPay && (
            <>
              <h2>Simulated checkout</h2>
              <p>No money moves. Choose a test outcome.</p>
              <div className="outcomes">
                {(Object.keys(modes) as Mode[]).map((m) => (
                  <button
                    key={m}
                    type="button"
                    disabled={busy}
                    aria-pressed={mode === m}
                    onClick={() => choose(m)}
                  >
                    {modes[m]}
                  </button>
                ))}
              </div>
              <button
                className="primary"
                type="button"
                disabled={busy || offline}
                onClick={() => pay(order)}
              >
                {declined ? "Retry" : "Pay"} {money(order.totalMinor)}
              </button>
              <button
                type="button"
                className="draft"
                disabled={busy || offline}
                onClick={() => release(order)}
              >
                Release seats
              </button>
            </>
          )}
          {confirmed && <Cancel order={order} refresh={() => refresh.current()} />}
          {confirmed || order.state === "cancellation_pending" ? (
            <a className="primary" href="/tickets">
              View my tickets
            </a>
          ) : pending ? (
            <button type="button" className="draft" onClick={() => refresh.current()}>
              Check status
            </button>
          ) : null}
        </div>
      </div>
    </div>
  );
}
