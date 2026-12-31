"use client";
import { Link } from "@farm.js/core";
import type { Model } from "@rowhop/contracts";
import { useEffect, useState } from "react";
import { Counter, Preference } from "./controls";
import { Discover, Poster } from "./discover";
import { readDraft } from "./draft";

type Event = Model["Event"];
function Unavailable({ missing = false }) {
  return (
    <section>
      <h1>{missing ? "Event not found" : "Listings unavailable"}</h1>
      {missing ? (
        <Link href="/">Browse events</Link>
      ) : (
        <button onClick={() => location.reload()} type="button">
          Try again
        </button>
      )}
    </section>
  );
}
export function Browser({ initial }: { initial: Event[] | null }) {
  return initial ? <Discover events={initial} /> : <Unavailable />;
}
export function Details({ event, missing }: { event: Event | null; missing: boolean }) {
  const [preference, setPreference] = useState("centre");
  const [party, setParty] = useState(1);
  const [error, setError] = useState(false);
  useEffect(() => {
    const draft = readDraft();
    if (draft && draft.eventId === event?.id) {
      setParty(draft.party);
      setPreference(draft.preference);
    }
  }, [event]);
  if (!event) return <Unavailable missing={missing} />;
  function save(destination: string) {
    try {
      sessionStorage.setItem("draft", JSON.stringify({ eventId: event?.id, party, preference }));
      location.assign(destination);
    } catch {
      setError(true);
    }
  }
  return (
    <article>
      <Poster event={event} />
      <section>
        <small>
          {event.kind === "cinema" ? "Screen One · 2D · English" : "Addis Arena · South stand"}
        </small>
        <h1>{event.title}</h1>
        <p>{event.description}</p>
        <div className="row">
          <strong>Tickets together</strong>
          <Counter party={party} change={setParty} />
        </div>
        <div className="row">
          <strong>Seat preference</strong>
          <Preference value={preference} change={setPreference} />
        </div>
        {event.kind === "cinema" ? (
          <button type="button" className="primary" onClick={() => save("/seats")}>
            See times & seats
          </button>
        ) : (
          <button type="button" className="primary" onClick={() => save("/seats?event=football")}>
            Choose section &amp; seats
          </button>
        )}
        <button type="button" className="draft" onClick={() => save("/tickets")}>
          Save draft →
        </button>
        <p>Drafts stay in this tab. No seats are held.</p>
        {error && <p role="alert">Allow tab storage to save a draft.</p>}
      </section>
    </article>
  );
}
