import { client, type Model } from "@rowhop/contracts";
import { QRCodeSVG } from "qrcode.react";
import { useState } from "react";
import { when } from "../groups/links";
import { seatName } from "../schedule";

const messages = {
  valid: "Ready to scan",
  redeemed: "Already admitted",
  suspended: "Suspended · Cancellation under review",
  revoked: "Revoked · Booking cancelled",
};
export function Pass({ ticket: t }: { ticket: Model["Ticket"] }) {
  const [code, set] = useState("");
  const [error, flag] = useState("");
  const [busy, load] = useState(false);
  async function open() {
    if (code) {
      set("");
      return;
    }
    load(true);
    flag("");
    const result = await client()
      .GET("/tickets/{ticketId}/credential", {
        params: { path: { ticketId: t.id } },
        cache: "no-store",
      })
      .catch(() => null);
    if (result?.data) set(result.data.credential);
    else flag("Cannot display this pass. Refresh your wallet to check its status.");
    load(false);
  }
  return (
    <div className="wallet-ticket" data-state={t.state}>
      <small>{messages[t.state]}</small>
      <h2>{t.eventTitle}</h2>
      <p>
        {when(t.startsAt)} · {t.venueName}
      </p>
      <b>{seatName(t.label)}</b>
      {t.state === "valid" && (
        <>
          <button type="button" className="primary" disabled={busy} onClick={open}>
            {code ? "Hide QR" : "Show QR"}
          </button>
          {code && (
            <div className="pass-code">
              <QRCodeSVG value={code} size={216} marginSize={4} title="One-use sandbox pass" />
              <p>Sandbox only · Present this once at the assigned gate. Keep the code private.</p>
              <button
                type="button"
                onClick={() =>
                  navigator.clipboard
                    .writeText(code)
                    .then(() => flag("Gate code copied."))
                    .catch(() => flag("Use the QR instead."))
                }
              >
                Copy gate code
              </button>
            </div>
          )}
          {error && <p role="status">{error}</p>}
        </>
      )}
    </div>
  );
}
