import { client, type Model } from "@rowhop/contracts";
import { useRef, useState } from "react";

export function Cancel({ order, refresh }: { order: Model["Order"]; refresh: () => void }) {
  const [reason, change] = useState("");
  const [busy, work] = useState(false);
  const [error, notice] = useState("");
  const key = useRef("");
  async function cancel() {
    work(true);
    notice("");
    key.current ||= crypto.randomUUID();
    const r = await client()
      .POST("/orders/{orderId}/cancellations", {
        params: { path: { orderId: order.id }, header: { "Idempotency-Key": key.current } },
        body: { reason: reason.trim() },
      })
      .catch(() => null);
    if (!r?.data)
      notice(
        r?.response.status === 409
          ? "This order can’t be cancelled after admission or the event start. Check your tickets."
          : "Couldn’t confirm the request. Check order status and try again.",
      );
    refresh();
    work(false);
  }
  return (
    <>
      {order.cancellationState === "denied" && (
        <p role="status">Cancellation declined. Your passes are active again.</p>
      )}
      {Date.parse(order.serverTime) < Date.parse(order.startsAt) && (
        <details className="cancel-order">
          <summary>Request cancellation</summary>
          <p>
            This suspends all {order.lines.length} passes, including guests’ passes. The venue
            reviews the whole booking. No refund is issued until approval.
          </p>
          <label>
            Reason
            <input
              maxLength={60}
              value={reason}
              onChange={(e) => {
                change(e.target.value);
                key.current = "";
              }}
              disabled={busy}
            />
          </label>
          <button type="button" disabled={!reason.trim() || busy} onClick={cancel}>
            Suspend passes and request review
          </button>
          {error && <p role="alert">{error}</p>}
        </details>
      )}
    </>
  );
}
