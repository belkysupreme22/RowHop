"use client";
import { Link } from "@farm.js/core";
import type { Model } from "@rowhop/contracts";
import { useEffect, useState } from "react";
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
function Poster({ event }: { event: Event }) {
  return (
    <div
      className={`poster ${event.kind}`}
      style={{ backgroundImage: `url(${new URL(event.poster).pathname})` }}
    >
      <span>{event.title}</span>
    </div>
  );
}
export function Browser({ initial }: { initial: Event[] | null }) {
  const [kind, choose] = useState("cinema");
  if (!initial) return <Unavailable />;
  return (
    <>
      <div className="row">
        <h1>In Addis Ababa</h1>
        <div className="tabs">
          {["cinema", "football"].map((item) => (
            <button
              key={item}
              type="button"
              aria-pressed={kind === item}
              onClick={() => choose(item)}
            >
              {item}
            </button>
          ))}
        </div>
      </div>
      {initial
        .filter((item) => item.kind === kind)
        .map((event) => (
          <article key={event.id}>
            <Link href={`/events/${event.id}`} aria-label={`Open ${event.title}`}>
              <Poster event={event} />
            </Link>
            <section>
              <small>
                {kind === "cinema" ? "Science fiction · 1h 52m" : "Football · League fixture"}
              </small>
              <h2>{event.title}</h2>
              <p>{event.description}</p>
              <Link className="primary" href={`/events/${event.id}`}>
                View event →
              </Link>
            </section>
          </article>
        ))}
      {!initial.some((event) => event.kind === kind) && <p>No events in this category yet.</p>}
    </>
  );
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
  function save() {
    try {
      sessionStorage.setItem("draft", JSON.stringify({ eventId: event?.id, party, preference }));
      location.assign("/tickets");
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
          <div className="step">
            <button
              type="button"
              aria-label="Remove ticket"
              disabled={party === 1}
              onClick={() => setParty(party - 1)}
            >
              −
            </button>
            <output>{party}</output>
            <button
              type="button"
              aria-label="Add ticket"
              disabled={party === 6}
              onClick={() => setParty(party + 1)}
            >
              +
            </button>
          </div>
        </div>
        <label className="row">
          Seat preference
          <select value={preference} onChange={(e) => setPreference(e.target.value)}>
            <option value="centre">Centre</option>
            <option value="aisle">Aisle</option>
            <option value="value">Lowest price</option>
          </select>
        </label>
        <button type="button" className="primary" onClick={save}>
          Save draft →
        </button>
        <p>Drafts stay in this tab. No seats are held.</p>
        {error && <p role="alert">Allow tab storage to save a draft.</p>}
      </section>
    </article>
  );
}
