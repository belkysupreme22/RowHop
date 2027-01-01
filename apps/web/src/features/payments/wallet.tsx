import { client, type Model } from "@rowhop/contracts";
import { useEffect, useState } from "react";
import { money } from "../schedule";
import { Pass } from "./pass";
export function Wallet() {
  const [orders, setOrders] = useState<Model["Order"][]>([]);
  const [tickets, setTickets] = useState<Model["Ticket"][]>();
  const [error, flag] = useState(false);
  useEffect(() => {
    let closed = false;
    let latest = 0;
    async function refresh() {
      const n = ++latest;
      const api = client();
      try {
        const [orders, tickets] = await Promise.all([
          api.GET("/me/orders"),
          api.GET("/me/tickets"),
        ]);
        if (closed || n !== latest) return;
        if (!orders.data || !tickets.data) throw Error();
        setOrders(orders.data);
        setTickets(tickets.data);
        flag(false);
      } catch {
        flag(true);
      }
    }
    refresh();
    const timer = setInterval(refresh, 2500);
    window.addEventListener("focus", refresh);
    return () => {
      closed = true;
      clearInterval(timer);
      window.removeEventListener("focus", refresh);
    };
  }, []);
  return (
    <>
      {error && <p role="alert">Can’t refresh tickets. Retrying…</p>}
      {tickets?.length === 0 && <p>No tickets issued yet.</p>}
      {tickets?.map((t) => (
        <Pass key={t.id + t.state} ticket={t} />
      ))}
      {orders.length > 0 && (
        <>
          <h2>Orders</h2>
          {orders.map((o) => (
            <a key={o.id} className="heldlink" href={`/orders?id=${o.id}`}>
              {o.eventTitle} · {money(o.totalMinor)} ·{" "}
              {o.state === "cancellation_pending"
                ? "Cancellation under review"
                : o.state === "cancelled" && o.paymentState === "verified"
                  ? `Cancelled · Refund ${o.refundState}`
                  : o.refundState !== "none"
                    ? `Refund · ${o.refundState}`
                    : o.paymentState === "pending"
                      ? "Checking payment"
                      : o.state === "awaiting_payment"
                        ? o.paymentState === "declined"
                          ? "Retry payment"
                          : "Checkout"
                        : o.state}
            </a>
          ))}
        </>
      )}
    </>
  );
}
