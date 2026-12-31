import { Link } from "@farm.js/core";
import type { Model } from "@rowhop/contracts";
import { useEffect, useState } from "react";
import { Icon } from "./controls";
import { HoldLinks } from "./hold-links";
import { day, screenings, time } from "./schedule";
import { useDeck } from "./use-deck";

type Event = Model["Event"];
export function Poster({ event }: { event: Event }) {
  return (
    <div
      className={`poster ${event.kind}`}
      style={{ backgroundImage: `url(${new URL(event.poster).pathname})` }}
    >
      <span>{event.title}</span>
    </div>
  );
}
export function Discover({ events }: { events: Event[] }) {
  const [kind, filter] = useState("all");

  const [saved, save] = useState<string[]>([]);
  const [shows, setShows] = useState<Model["Show"][]>([]);

  useEffect(() => {
    screenings()
      .then(setShows)
      .catch(() => setShows([]));
    try {
      setSaved();
    } catch {}
    function setSaved() {
      const list = JSON.parse(localStorage.getItem("saved-events") ?? "[]");
      if (Array.isArray(list)) save(list);
    }
  }, []);
  const list = events.filter(
    (e) => kind === "all" || kind === e.kind || (kind === "saved" && saved.includes(e.id)),
  );
  const deck = useDeck(list);
  const { current, index } = deck;
  const cinema = current?.kind === "cinema";
  function like() {
    const next = saved.includes(current.id)
      ? saved.filter((id) => id !== current.id)
      : [...saved, current.id];
    save(next);
    try {
      localStorage.setItem("saved-events", JSON.stringify(next));
    } catch {}
  }
  return (
    <div className="discovery">
      <HoldLinks />
      <div className="browsebar">
        <h1>
          <Icon name="pin" />
          Addis Ababa
        </h1>
        <div className="tabs">
          {["all", "cinema", "football", "saved"].map((item) => (
            <button
              key={item}
              type="button"
              aria-pressed={kind === item}
              onClick={() => {
                filter(item);
                deck.reset();
              }}
            >
              {item === "all" ? "All events" : item}
            </button>
          ))}
        </div>
      </div>
      {current ? (
        <article
          className="feature"
          onFocus={(e) => deck.pause(e.target.matches(":focus-visible"))}
          onBlur={() => deck.pause(false)}
          onPointerEnter={(e) => {
            if (e.pointerType === "mouse") deck.over(true);
          }}
          onPointerLeave={() => deck.over(false)}
          onTouchStart={() => deck.touch(true)}
          onTouchEnd={() => deck.touch(false)}
          onTouchCancel={() => deck.touch(false)}
        >
          <div className="stack" ref={deck.stack}>
            {list.length > 1 && (
              <div className="under" aria-hidden="true">
                <Poster event={list[(index + 1) % list.length]} />
              </div>
            )}
            {deck.outgoing && (
              <div key={deck.outgoing.id} aria-hidden="true" className="leaving">
                <Poster event={deck.outgoing} />
              </div>
            )}
            <Link
              key={current.id}
              href={`/events/${current.id}`}
              aria-label={`Open ${current.title}`}
            >
              <Poster event={current} />
            </Link>
            <button
              className="fav"
              type="button"
              aria-pressed={saved.includes(current.id)}
              aria-label="Save event"
              onClick={like}
            >
              <Icon name="heart" />
            </button>
          </div>
          <section>
            <div
              key={current.id}
              className="event-copy"
              aria-live={deck.playing ? "off" : "polite"}
            >
              <small>{cinema ? "1h 52m · Screen One" : "League fixture · Addis Arena"}</small>
              <h2>{current.title}</h2>
              <div className="tags">
                {(cinema
                  ? ["Sci-fi", "2D · English", "ETB 350"]
                  : ["Football", "From ETB 450"]
                ).map((tag) => (
                  <span key={tag}>{tag}</span>
                ))}
              </div>
              <p>{current.description}</p>
            </div>
            <div className="actions">
              <Link className="primary" href={`/events/${current.id}`}>
                View event →
              </Link>
              <Link
                className="outline"
                href={cinema ? "/seats?preview=1" : "/seats?event=football&preview=1"}
              >
                <Icon name="expand" /> Seat view
              </Link>
            </div>
          </section>
        </article>
      ) : (
        <p>
          {kind === "saved" ? "Tap the heart on a poster to save it here." : "No events available."}
        </p>
      )}
      {(kind === "all" || kind === "cinema") && shows.length > 0 && (
        <div className="times">
          <h3>Next screenings</h3>
          <div>
            {shows.slice(0, 3).map((show) => (
              <Link key={show.id} href={`/seats?show=${show.id}`}>
                <span>{day(show)}</span>
                <strong>{time(show)}</strong>Umbra
              </Link>
            ))}
          </div>
        </div>
      )}
      {kind !== "saved" && (
        <>
          <h3>Coming soon</h3>
          <div className="coming">
            {kind !== "football" && (
              <div>
                <div className="still taxi" />
                Night Fare <small>Thriller · Amharic</small>
              </div>
            )}
            {kind !== "cinema" && (
              <div>
                <div className="still match" />
                Stars vs Rovers <small>Football · Addis Arena</small>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
