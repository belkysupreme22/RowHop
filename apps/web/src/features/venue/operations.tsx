import { client, type Model } from "@rowhop/contracts";
import { useEffect, useState } from "react";
import { when } from "../groups/links";
import { money } from "../schedule";
import type { Assignment } from "./venue";

type Entry = {
  performanceId: string;
  id: string;
  action: string;
  result: string;
  reason?: string;
  gate?: string;
  createdAt: string;
};
const api = client();
function Review({ item, refresh }: { item: Model["Refund"]; refresh: () => void }) {
  const [reason, change] = useState(""),
    [busy, work] = useState(false),
    [message, notice] = useState("");
  const key = useState(() => crypto.randomUUID())[0];
  async function decide(decision: "approve" | "deny") {
    work(true);
    const r = await api
      .POST("/ops/refunds/{refundId}/decision", {
        params: { path: { refundId: item.id }, header: { "Idempotency-Key": key } },
        body: { reason, decision },
      })
      .catch(() => null);
    if (!r?.data) notice("Decision unconfirmed. Check the queue before retrying.");
    refresh();
    work(false);
  }
  return (
    <div className="op-item">
      <small>
        {item.eventTitle} · {when(item.startsAt ?? "")} · {item.state}
      </small>
      <p>
        Order {item.orderId.slice(0, 8).toUpperCase()} · {money(item.amountMinor)}
      </p>
      <b>{item.reason}</b>
      {item.state === "requested" && (
        <details>
          <summary>Review request</summary>
          <p>
            Approval revokes every pass and starts a sandbox refund. Denial restores the passes.
          </p>
          <label>
            Decision reason
            <input value={reason} maxLength={60} onChange={(e) => change(e.target.value)} />
          </label>
          <button type="button" disabled={busy || !reason.trim()} onClick={() => decide("approve")}>
            Approve refund
          </button>
          <button type="button" disabled={busy || !reason.trim()} onClick={() => decide("deny")}>
            Deny
          </button>
        </details>
      )}
      {message && <p role="alert">{message}</p>}
    </div>
  );
}
export function Operations({ show }: { show: Assignment }) {
  const [items, set] = useState<Model["Refund"][]>([]),
    [entries, audit] = useState<Entry[]>([]);
  const [_revision, update] = useState(0),
    [error, flag] = useState(false);
  const [busy, work] = useState(false),
    [message, notice] = useState("");
  const refresh = () => update((n) => n + 1);
  useEffect(() => {
    let active = true;
    async function read() {
      try {
        const [queue, log] = await Promise.all([
          api.GET("/ops/refunds"),
          fetch("/api/v1/ops/audit"),
        ]);
        if (!queue.data || !log.ok) throw Error();
        const records: Entry[] = await log.json();
        if (!active) return;
        set(queue.data);
        audit(records.filter((r) => r.performanceId === show.id));
        flag(false);
      } catch {
        if (active) flag(true);
      }
    }
    read();
    const t = setInterval(read, 3500);
    return () => {
      active = false;
      clearInterval(t);
    };
  }, [show.id]);
  async function block(data: FormData) {
    work(true);
    notice("");
    try {
      const label = String(data.get("seat")).trim().toUpperCase();
      const path = { performanceId: show.id };
      let snapshot = (
        await api.GET("/performances/{performanceId}/inventory", { params: { path } })
      ).data;
      if (!snapshot) throw Error();
      if (!snapshot.seats.length) {
        const sectionId = snapshot.sections.find((s) => s.label === label.split("-")[0])?.id;
        if (!sectionId) throw Error();
        snapshot = (
          await api.GET("/performances/{performanceId}/inventory", {
            params: { path, query: { sectionId } },
          })
        ).data;
      }
      const seat = snapshot?.seats.find((s) => s.label === label);
      if (!seat) throw Error();
      const blocked = data.get("action") === "block";
      const result = await api.POST("/ops/performances/{performanceId}/blocks", {
        params: { path, header: { "Idempotency-Key": crypto.randomUUID() } },
        body: { seatIds: [seat.id], blocked, reason: String(data.get("reason")) },
      });
      if (!result.data) throw Error();
      notice(`${label} · ${blocked ? "Blocked" : "Reopened"}`);
      refresh();
    } catch {
      notice("Check seat and status. Held and sold seats can’t be changed.");
    } finally {
      work(false);
    }
  }
  return (
    <>
      {error && <p role="alert">Can’t refresh operations. Check your staff session.</p>}
      <h2>Seat availability</h2>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          block(new FormData(e.currentTarget, (e.nativeEvent as SubmitEvent).submitter));
        }}
      >
        <label>
          Seat label
          <input name="seat" required placeholder={show.title === "Umbra" ? "F8" : "213-9-19"} />
        </label>
        <label>
          Reason
          <input name="reason" required maxLength={60} />
        </label>
        <button name="action" value="block" type="submit" disabled={busy}>
          Block seat
        </button>{" "}
        <button name="action" value="open" type="submit" disabled={busy}>
          Reopen seat
        </button>
        {message && <p role="status">{message}</p>}
      </form>
      <h2>Cancellation queue · All assigned venues</h2>
      {!error && !items.length && <p>No pending requests.</p>}
      {items.map((item) => (
        <Review key={item.id} item={item} refresh={refresh} />
      ))}
      <h2>Recent activity · Selected event</h2>
      {entries.map((e) => (
        <div key={e.id} className="op-item">
          <b>
            {e.action} · {e.result}
          </b>
          <p>
            {when(e.createdAt)} · {e.reason ?? e.gate ?? "Staff check"}
          </p>
        </div>
      ))}
    </>
  );
}
