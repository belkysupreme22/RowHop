import { client, type Model } from "@rowhop/contracts";
import { useState } from "react";
import { money, seatName } from "../schedule";
import { when } from "./links";
export type Draft = {
  key: string;
  show: Model["Show"];
  title: string;
  venue: string;
  seats: Model["Seat"][];
};
export function Create({ draft }: { draft: Draft }) {
  const [mine, choose] = useState(draft.seats[0].id);
  const [error, notice] = useState("");
  const [busy, set] = useState(false);
  const friends = draft.seats.filter((s) => s.id !== mine);
  async function create(form: FormData) {
    set(true);
    try {
      const body = {
        performanceId: draft.show.id,
        organiserSeatId: mine,
        friends: friends.map((s, i) => ({
          displayName: String(form.get(`name${i}`)).trim(),
          email: String(form.get(`email${i}`)).trim(),
          seatId: s.id,
        })),
      };
      const result = await client().POST("/plans", {
        params: { header: { "Idempotency-Key": draft.key } },
        body,
      });
      if (!result.data) {
        notice(
          "Check that each friend has a different email from you and the others, and that seats are still available.",
        );
        return;
      }
      sessionStorage.removeItem("group-draft");
      location.replace(`/groups?id=${result.data.id}`);
    } catch {
      notice("Couldn’t create the group. Try again.");
    } finally {
      set(false);
    }
  }
  return (
    <form
      className="group"
      onSubmit={(e) => {
        e.preventDefault();
        create(new FormData(e.currentTarget));
      }}
    >
      <small>
        {draft.venue} · {when(draft.show.startsAt)}
      </small>
      <h1>Plan with friends</h1>
      <p>
        {draft.title} · One link for everyone. Only the invited email can claim each seat. You’ll
        pay for the group.
      </p>
      <h2>Which seat is yours?</h2>
      <div className="pills">
        {draft.seats.map((s) => (
          <button
            key={s.id}
            type="button"
            aria-pressed={mine === s.id}
            onClick={() => choose(s.id)}
          >
            {s.label}
          </button>
        ))}
      </div>
      {friends.map((s, i) => (
        <div className="friend" key={draft.seats[i].id}>
          <b>
            {seatName(s.label)} · {money(s.priceMinor)}
          </b>
          <label>
            Friend {i + 1} name
            <input name={`name${i}`} required maxLength={60} />
          </label>
          <label>
            Friend {i + 1} email
            <input name={`email${i}`} required type="email" />
          </label>
        </div>
      ))}
      {error && <p role="alert">{error}</p>}
      <button type="submit" className="primary" disabled={busy}>
        Create group
      </button>
      <p>Creating a group doesn’t hold seats or send emails. Share the link yourself.</p>
      <a href="/" className="text">
        Back to events
      </a>
    </form>
  );
}
