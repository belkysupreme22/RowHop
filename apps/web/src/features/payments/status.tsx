import type { Model } from "@rowhop/contracts";
export function Status({ order: o, seconds }: { order: Model["Order"]; seconds: number }) {
  const active = o.state === "awaiting_payment" && seconds > 0;
  const confirmed = o.state === "confirmed";
  if (o.state === "cancellation_pending")
    return (
      <p role="status">
        All passes are suspended while the venue reviews your request. No refund has been issued.
      </p>
    );
  const message = confirmed
    ? `Payment verified · ${o.ticketIds.length} ${o.ticketIds.length === 1 ? "seat" : "seats"} booked. Sandbox only.`
    : o.paymentState === "pending"
      ? "We’re verifying this payment. Don’t pay again. You can return through My tickets."
      : o.paymentState === "review"
        ? "We couldn’t apply this payment. No tickets were issued. Don’t pay again."
        : o.state === "cancelled"
          ? o.paymentState === "verified"
            ? "All passes have been revoked."
            : "Seats released."
          : !active
            ? "Your hold expired. Pick new seats to continue."
            : o.paymentState === "declined"
              ? "No charge was made. You can retry before your hold expires."
              : "Your seats are reserved until the countdown ends.";
  return (
    <>
      {active && (
        <div className="deadline">
          Seats held for {Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, "0")}
        </div>
      )}
      <p role="status">{message}</p>
      {o.refundState !== "none" && (
        <p role="alert">
          {o.refundState === "requested"
            ? o.state === "cancelled"
              ? "Refund requested."
              : "Payment needs manual review."
            : o.refundState === "succeeded"
              ? o.state === "cancelled"
                ? "Refund completed."
                : "Surplus payment refunded."
              : o.refundState === "failed"
                ? "Refund failed. The case remains open for review."
                : "Refund in progress."}
        </p>
      )}
      {!active && !confirmed && o.paymentState !== "pending" && o.paymentState !== "review" && (
        <a href="/" className="primary">
          Browse events
        </a>
      )}
    </>
  );
}
