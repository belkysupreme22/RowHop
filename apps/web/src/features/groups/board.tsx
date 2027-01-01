import { client, type Model } from "@rowhop/contracts";
import { useState } from "react";
import { money } from "../schedule";
import { when } from "./links";
import { Member } from "./member";

const api = client();
export function Board({
  plan: p,
  update,
}: {
  plan: Model["Plan"];
  update: (p: Model["Plan"]) => void;
}) {
  const [link, setLink] = useState("");
  const [busy, working] = useState(false);
  const [error, notice] = useState("");
  const [copied, mark] = useState(false);
  const [quote, review] = useState<{ value: Model["Quote"]; version: number; key: string }>();
  const mine = p.members.find((m) => m.id === p.viewerId);
  const host = mine?.role === "organiser";
  const open = p.state === "planning";
  const ready = p.members.every((m) => m.vote === "going" && m.available);
  const total = p.members.reduce((sum, m) => sum + (m.priceMinor ?? 0), 0);
  const stadium = p.venueName === "Addis Arena";
  const path = { planId: p.id };
  const holdUrl = (id: string) => `/seats?${stadium ? "event=football&" : ""}hold=${id}`;
  async function run(action: () => Promise<void>) {
    if (busy) return;
    working(true);
    notice("");
    try {
      await action();
    } catch {
      notice("The plan or seats may have changed. Review the latest replies and try again.");
      review(undefined);
      const result = await api.GET("/plans/{planId}", { params: { path } }).catch(() => null);
      if (result?.data) update(result.data);
    } finally {
      working(false);
    }
  }
  const headers = () => ({ "Idempotency-Key": crypto.randomUUID(), "If-Match": `"${p.version}"` });
  function reply(vote: "going" | "declined") {
    run(async () => {
      const result = await api.PATCH("/plans/{planId}/vote", {
        params: { header: headers(), path },
        body: { vote },
      });
      if (!result.data) throw Error();
      update(result.data);
    });
  }
  function edit(memberId: string, body: Model["Change"]) {
    run(async () => {
      const result = await api.PATCH("/plans/{planId}/members/{memberId}", {
        params: { header: headers(), path: { ...path, memberId } },
        body,
      });
      if (!result.data) throw Error();
      update(result.data);
    });
  }
  function share(rotate: boolean) {
    run(async () => {
      const r = await api.POST("/plans/{planId}/link", {
        params: { path, header: headers() },
        body: { rotate },
      });
      if (!r.data) throw Error();
      setLink(r.data.joinUrl);
      mark(false);
    });
  }
  const current = quote?.version === p.version ? quote : undefined;
  function proceed() {
    run(async () => {
      if (current) {
        const r = await api.POST("/holds", {
          params: { header: { "Idempotency-Key": current.key } },
          body: { quoteId: current.value.id },
        });
        if (!r.data) throw Error();
        location.assign(holdUrl(r.data.id));
        return;
      }
      const result = await api.POST("/quotes", {
        params: { header: { "Idempotency-Key": crypto.randomUUID() } },
        body: {
          performanceId: p.performanceId,
          planId: p.id,
          planVersion: p.version,
          seatIds: p.members.map((m) => m.seatId),
        },
      });
      if (!result.data) throw Error();
      review({ value: result.data, version: p.version, key: crypto.randomUUID() });
    });
  }
  if (!mine) return null;
  return (
    <div className="booking group">
      <div className="bar">
        <a href="/tickets" className="text">
          ← My tickets
        </a>
        <small>{p.state}</small>
      </div>
      <h1>{p.eventTitle}</h1>
      <p>
        {p.venueName} · {when(p.startsAt ?? "")}
      </p>
      <div className="booking-grid">
        <div>
          <div className="bar">
            <h2>Your view · {mine.label}</h2>
            <b>{money(mine.priceMinor ?? 0)}</b>
          </div>
          <div className="preview">
            <iframe
              title="Your assigned seat"
              src={stadium ? "/stadium/view.html" : "/cinema/view.html"}
              key={mine.seatId}
              onLoad={(e) =>
                e.currentTarget.contentWindow?.postMessage(
                  { type: "seat", seat: mine.label, sold: [] },
                  location.origin,
                )
              }
            />
          </div>
          {open && <p>Proposed seats · No reservation yet. Reply by {when(p.expiresAt)}.</p>}
          {!open && (
            <p role="status">
              {p.state === "paid"
                ? "Booking confirmed. Find your sandbox ticket in My tickets."
                : p.state === "held"
                  ? "The organiser is holding these seats. No payment taken."
                  : `This plan has ${p.state === "cancelled" ? "been cancelled" : "expired"}.`}
            </p>
          )}
          {p.holdId && (
            <a className="primary" href={holdUrl(p.holdId)}>
              Resume hold
            </a>
          )}
          {open &&
            (!host ? (
              <div className="pills">
                <button
                  type="button"
                  aria-pressed={mine.vote === "going"}
                  disabled={busy || !mine.available}
                  onClick={() => reply("going")}
                >
                  I’m going
                </button>
                <button
                  type="button"
                  aria-pressed={mine.vote === "declined"}
                  disabled={busy}
                  onClick={() => reply("declined")}
                >
                  Can’t make it
                </button>
              </div>
            ) : link ? (
              <>
                <label>
                  Private group link
                  <input readOnly value={link} onFocus={(e) => e.target.select()} />
                </label>
                <div className="bar">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      navigator.clipboard
                        .writeText(link)
                        .then(() => mark(true))
                        .catch(() => notice("Select and copy the link above."))
                    }
                  >
                    {copied ? "Copied" : "Copy link"}
                  </button>
                  <button
                    type="button"
                    className="text"
                    disabled={busy}
                    onClick={() => share(true)}
                  >
                    Replace link
                  </button>
                </div>
                <p>Send this same link to each guest. Replacing it disables the old link.</p>
              </>
            ) : (
              <button className="draft" type="button" disabled={busy} onClick={() => share(false)}>
                Get group link
              </button>
            ))}
          {error && <p role="alert">{error}</p>}
        </div>
        <div className="summary">
          <div className="bar">
            <h2>Group of {p.members.length}</h2>
            <small>{p.members.filter((m) => m.vote === "going").length} going</small>
          </div>
          <fieldset disabled={busy}>
            {p.members.map((m) => (
              <Member
                key={m.id}
                plan={p}
                mine={m.id === mine.id}
                m={m}
                edit={host && open ? (change) => edit(m.id, change) : undefined}
              />
            ))}
          </fieldset>
          {open && host && (
            <>
              {!ready && (
                <p>
                  {p.members.some((m) => !m.available)
                    ? "A seat is unavailable. Change the seat or release it."
                    : "Resolve all waiting or declined seats to continue."}
                </p>
              )}
              {current && (
                <p>Price reviewed. Hold these seats for up to five minutes. No payment yet.</p>
              )}
              <div className="paybar">
                <div>
                  <small>Group total</small>
                  <strong>{money(current?.value.totalMinor ?? total)}</strong>
                </div>
                <button
                  type="button"
                  className="primary"
                  disabled={!ready || busy}
                  onClick={proceed}
                >
                  {current ? "Hold seats" : "Review seats"}
                </button>
              </div>
              <details>
                <summary>Cancel plan</summary>
                <button
                  disabled={busy}
                  type="button"
                  onClick={() =>
                    run(async () => {
                      const r = await api.POST("/plans/{planId}/cancel", {
                        params: { path, header: headers() },
                      });
                      if (!r.data) throw Error();
                      update(r.data);
                    })
                  }
                >
                  Confirm cancellation
                </button>
              </details>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
