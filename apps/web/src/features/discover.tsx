import { Link } from "@farm.js/core";
import type { Model } from "@rowhop/contracts";
import { useEffect, useRef, useState } from "react";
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
  const start = useRef(0);
  const moved = useRef(false);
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
  const { current, step, index } = deck;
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
          onFocus={(e) => {
            if (e.target.matches(":focus-visible")) deck.pause(true);
          }}
        >
          <div
            className="stack"
            ref={deck.stack}
            onPointerEnter={(e) => {
              if (e.pointerType === "mouse") deck.over(true);
            }}
            onPointerLeave={() => deck.over(false)}
            onTouchCancel={() => deck.touch(false)}
            onTouchStart={(e) => {
              deck.touch(true);
              start.current = e.touches[0].clientX;
              moved.current = false;
            }}
            onTouchEnd={(e) => {
              deck.touch(false);
              const dx = start.current - e.changedTouches[0].clientX;
              if (Math.abs(dx) > 35 && list.length > 1) {
                moved.current = true;
                step(Math.sign(dx));
              }
            }}
          >
            {list.length > 1 && (
              <div className="under" aria-hidden="true">
                <Poster event={list[(index + 1) % list.length]} />
              </div>
            )}
            {deck.outgoing && (
              <div
                key={deck.outgoing.card.id}
                aria-hidden="true"
                className={deck.outgoing.direction > 0 ? "leaving" : "leaving right"}
              >
                <Poster event={deck.outgoing.card} />
              </div>
            )}
            <Link
              key={current.id}
              href={`/events/${current.id}`}
              aria-label={`Open ${current.title}`}
              onClick={(e) => {
                if (moved.current) {
                  e.preventDefault();
                  moved.current = false;
                }
              }}
            >
              <Poster event={current} />
            </Link>
            {list.length > 1 && !deck.reduced && (
              <button
                className="autoplay"
                type="button"
                aria-label={deck.paused ? "Play posters" : "Pause posters"}
                onClick={() => deck.pause(!deck.paused)}
              >
                <Icon name={deck.paused ? "play" : "pause"} />
              </button>
            )}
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
            {list.length > 1 && (
              <div className="decknav">
                <button type="button" aria-label="Previous poster" onClick={() => step(-1)}>
                  <Icon name="back" />
                </button>
                {list.map((event, i) => (
                  <button
                    key={event.id}
                    className="dot"
                    type="button"
                    aria-label={`Show ${event.title}`}
                    aria-pressed={event.id === current.id}
                    onClick={() => step(i - index)}
                  />
                ))}
                <button type="button" aria-label="Next poster" onClick={() => step(1)}>
                  <Icon name="next" />
                </button>
              </div>
            )}
            <div aria-live={deck.playing ? "off" : "polite"}>
              <small>{cinema ? "1h 52m · Screen One" : "League fixture · Addis Arena"}</small>
              <h2>{current.title}</h2>
              <div className="tags">
                {(cinema ? ["Sci-fi", "2D · English", "ETB 350"] : ["Football", "South stand"]).map(
                  (tag) => (
                    <span key={tag}>{tag}</span>
                  ),
                )}
              </div>
              <p>{current.description}</p>
            </div>
            <div className="actions">
              <Link className="primary" href={`/events/${current.id}`}>
                View event →
              </Link>
              {cinema && (
                <Link className="outline" href="/seats?preview=1">
                  <Icon name="expand" /> Seat view
                </Link>
              )}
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
