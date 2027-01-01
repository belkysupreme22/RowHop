"use client";
import { client, type Model } from "@rowhop/contracts";
import { useEffect, useRef, useState } from "react";
import { Counter, Icon } from "../controls";
import { readDraft } from "../draft";
import { Login } from "../identity";
import { cinemaId, day, derbyId, money, screenings, seatName, time } from "../schedule";
import { MapView, Sessions } from "./map";
import { Preview } from "./preview";
import { Receipt } from "./receipt";
import { StadiumMap } from "./stadium-map";
import { useInventory } from "./use-inventory";

type Show = Model["Show"];
type Stage = "map" | "view" | "login" | "quote";
const api = client();
export function Booking() {
  const [shows, setShows] = useState<Show[]>([]);
  const [show, choose] = useState<Show>();
  const [hold, confirm] = useState<Model["Hold"]>();
  const [stage, go] = useState<Stage>("map");
  const [party, count] = useState(1);
  const [preferred, prefer] = useState("central");
  const [ids, select] = useState<string[] | null>(null);
  const [error, notice] = useState("");
  const [busy, working] = useState(false);
  const [quote, price] = useState<Model["Quote"]>();
  const key = useRef("");
  const [browseRow, browse] = useState("");
  const [section, setSection] = useState<string>();
  const [pinned, pin] = useState("");
  const stadium = show?.eventId === derbyId;
  const venue = stadium ? "Addis Arena" : "Screen One";
  const title = stadium ? "Addis Derby" : "Umbra";
  const query = stadium ? "event=football&" : "";
  const { snapshot, choices, stale } = useInventory(hold ? "" : (show?.id ?? ""), party, section);
  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const holdId = params.get("hold");
    async function start() {
      const eventId = params.get("event") === "football" ? derbyId : cinemaId;
      const all = await screenings(eventId);
      setShows(all);
      if (holdId) {
        const result = await api.GET("/holds/{holdId}", { params: { path: { holdId } } });
        if (!result.data) throw Error("Open My tickets to recover your active hold.");
        confirm(result.data);
        return;
      }
      if (!all.length) throw Error("No upcoming screenings.");
      const draft = readDraft();
      if (draft?.eventId === eventId) {
        count(draft.party);
        prefer(draft.preference === "centre" ? "central" : draft.preference);
      }
      const resume = params.has("resume")
        ? JSON.parse(sessionStorage.getItem("seat-selection") ?? "null")
        : null;
      const current = all.find((s) => s.id === (resume?.show ?? params.get("show"))) ?? all[0];
      if (eventId === derbyId) {
        const result = await api.GET("/performances/{performanceId}/inventory", {
          params: { path: { performanceId: current.id } },
        });
        const sections = result.data?.sections ?? [];
        const lowest = draft?.eventId === eventId && draft.preference === "value";
        const chosen =
          sections.find((s) => resume?.show === current.id && s.id === resume.section) ??
          sections.find(
            (s) => s.available && (lowest ? s.fromMinor === current.fromMinor : s.label === "213"),
          ) ??
          sections.find((s) => s.available) ??
          sections[0];
        if (!chosen) throw Error();
        setSection(chosen.id);
      }
      choose(current);
      if (resume?.show === current.id && Array.isArray(resume.ids)) {
        select(resume.ids);
        count(resume.ids.length);
        go("view");
      } else if (params.has("preview")) go("view");
    }
    start().catch((e) =>
      notice(
        e instanceof Error && e.message.startsWith("Open My")
          ? e.message
          : "Couldn’t load seats. Please try again.",
      ),
    );
  }, []);
  const suggested = (choices.find((c) => c.reason === preferred) ?? choices[0])?.seatIds ?? [];
  const selected = ids ?? suggested;
  const suggestionKey = suggested.join(",");
  useEffect(() => {
    if (stage === "view" && ids === null && suggestionKey) select(suggestionKey.split(","));
  }, [stage, ids, suggestionKey]);
  const seats = snapshot?.seats.filter((s) => selected.includes(s.id)) ?? [];
  const total = seats.reduce((sum, s) => sum + s.priceMinor, 0);
  const valid = seats.length === party && seats.every((s) => s.status === "available");
  function reset(next: Show, size: number) {
    if (busy) return;
    browse("");
    choose(next);
    count(size);
    select(null);
    notice("");
    price(undefined);
    go("map");
    history.replaceState(null, "", `/seats?${query}show=${next.id}`);
  }
  function pick(id: string) {
    if (busy) return;
    notice("");
    select(
      selected.includes(id)
        ? selected.filter((s) => s !== id)
        : [...selected.slice(selected.length >= party ? 1 : 0), id],
    );
  }
  async function proceed() {
    if (!show || busy || !valid) return;
    working(true);
    notice("");
    try {
      if (stage === "quote" && quote) {
        const result = await api.POST("/holds", {
          params: { header: { "Idempotency-Key": key.current } },
          body: { quoteId: quote.id },
        });
        if (result.data) {
          confirm(result.data);
          history.replaceState(null, "", `/seats?${query}hold=${result.data.id}`);
          return;
        }
        if (result.response.status === 401) {
          go("login");
          return;
        }
        if (result.response.status >= 500) throw Error();
        notice(
          result.response.status === 410
            ? "Your quote expired. Review the seats again."
            : "Availability changed. Pick another block.",
        );
        go("map");
        select(null);
        return;
      }
      const result = await api.POST("/quotes", {
        params: { header: { "Idempotency-Key": crypto.randomUUID() } },
        body: { performanceId: show.id, seatIds: selected },
      });
      if (result.response.status === 401) {
        try {
          sessionStorage.setItem(
            "seat-selection",
            JSON.stringify({ show: show.id, ids: selected, section }),
          );
        } catch {}
        go("login");
      } else if (result.data) {
        price(result.data);
        key.current = crypto.randomUUID();
        go("quote");
      } else {
        notice(
          result.response.status === 409
            ? "Those seats just changed. Review the latest selection."
            : "Couldn’t quote these seats. Try another time.",
        );
        select(null);
        go("map");
      }
    } catch {
      notice("Connection interrupted. Retry to check the reservation.");
    } finally {
      working(false);
    }
  }
  if (hold) return <Receipt hold={hold} show={shows.find((s) => s.id === hold.performanceId)} />;
  if (!show || !snapshot)
    return (
      <section>
        <p role="status">{error || (stale ? "Seats unavailable." : "Loading seats…")}</p>
        {(error || stale) && (
          <button type="button" className="primary" onClick={() => location.reload()}>
            Retry
          </button>
        )}
      </section>
    );
  if (stage === "login")
    return (
      <>
        <button type="button" className="text" onClick={() => go("view")}>
          <Icon name="back" />
          Your view
        </button>
        <Login
          onSuccess={() => {
            go("view");
            proceed();
          }}
        />
      </>
    );
  const mapping = stage === "map";
  const summary = stage === "quote" && quote ? quote.totalMinor : total;
  const gap = stadium
    ? seats.some((seat, i) => {
        if (!i) return false;
        const [block, row, n] = seats[i - 1].label.split("-");
        return seat.label !== `${block}-${row}-${Number(n) + 1}`;
      })
    : seats.some(
        (seat, i) =>
          i > 0 &&
          (seat.label[0] !== seats[i - 1].label[0] ||
            [5, 13].includes(+seat.label.slice(1)) ||
            +seat.label.slice(1) !== +seats[i - 1].label.slice(1) + 1),
      );
  const [block, row, first] = seats[0]?.label.split("-") ?? [];
  const last = seats.at(-1)?.label.split("-")[2];
  const selection =
    stadium && seats.length
      ? gap
        ? `Sec ${block} · ${seats.length} split`
        : `${block} · R${row} · ${first}${first !== last ? `–${last}` : ""}`
      : seats.map((s) => s.label).join(", ") || "No seats";
  return (
    <div className="booking">
      <div className="bar topbar">
        {mapping ? (
          <a href={`/events/${show.eventId}`} aria-label={`Back to ${title}`}>
            <Icon name="back" />
          </a>
        ) : (
          <button
            type="button"
            disabled={busy}
            aria-label="Back to map"
            onClick={() => {
              go("map");
              notice("");
            }}
          >
            <Icon name="back" />
          </button>
        )}
        <h1>{stage === "quote" ? "Review seats" : venue}</h1>
        <span>{title}</span>
      </div>
      <div className="booking-grid">
        <div>
          {mapping ? (
            stadium ? (
              <StadiumMap
                browsing={browseRow}
                browse={browse}
                snapshot={snapshot}
                selected={selected}
                pick={pick}
                change={(id) => {
                  browse("");
                  setSection(id);
                  select(null);
                  notice("");
                }}
              />
            ) : (
              <MapView seats={snapshot.seats} selected={selected} pick={pick} />
            )
          ) : (
            <Preview
              pinned={pinned}
              onPin={
                stadium
                  ? (label) => {
                      pin(label);
                      if (label) {
                        go("map");
                        window.scrollTo(0, 0);
                      }
                    }
                  : undefined
              }
              seats={seats}
              sold={
                stadium ? [] : snapshot.seats.filter((s) => s.status === "sold").map((s) => s.label)
              }
            />
          )}
        </div>
        <div className="summary">
          {mapping ? (
            <>
              <div className="bar">
                <b>Tickets together</b>
                <Counter party={party} change={(n) => reset(show, n)} />
              </div>
              {stadium ? (
                <>
                  <p>
                    {day(show)} · Kickoff {time(show)}
                  </p>
                  {pinned && (
                    <button type="button" className="text" onClick={() => pin("")}>
                      Clear pinned view · {pinned}
                    </button>
                  )}
                </>
              ) : (
                <Sessions shows={shows} current={show} choose={(s) => reset(s, party)} />
              )}
              <div className="bar">
                <span>
                  {seats.length} of {party} selected
                </span>
                <button
                  type="button"
                  className="text"
                  onClick={() => {
                    browse("");
                    select(null);
                  }}
                >
                  Best available
                </button>
              </div>
              {!choices.length && (
                <p>
                  No adjacent block available. Select individually or change{" "}
                  {stadium ? "section" : "time"}.
                </p>
              )}
            </>
          ) : (
            <>
              <h3>{title}</h3>
              <p>
                {day(show)} · {time(show)} · {venue}
              </p>
              {stage === "view" && party > 1 && (
                <button
                  type="button"
                  className="draft"
                  disabled={!valid || stale}
                  onClick={() => {
                    try {
                      sessionStorage.setItem(
                        "group-draft",
                        JSON.stringify({ show, title, venue, seats, key: crypto.randomUUID() }),
                      );
                      location.assign("/groups");
                    } catch {
                      notice("Allow tab storage to start a group.");
                    }
                  }}
                >
                  Plan with friends
                </button>
              )}
              {seats.map((s) => (
                <div key={s.id} className="line">
                  <span>{seatName(s.label)}</span>
                  <b>{money(s.priceMinor)}</b>
                </div>
              ))}
              <p>
                {stage === "quote"
                  ? "Price valid for up to one minute. Hold these seats for up to five minutes."
                  : "Preview only. Your seats are still open to others."}
              </p>
            </>
          )}
          {gap && <p role="alert">Your selection is split across seats or aisles.</p>}
          {(error || stale || seats.some((s) => s.status !== "available")) && (
            <p role="alert">
              {error ||
                (stale ? `Reconnecting to ${venue}…` : "A seat was just taken. Choose again.")}
            </p>
          )}
          <div className="paybar">
            <div>
              <small>{selection}</small>
              <strong>{money(summary)}</strong>
            </div>
            <button
              type="button"
              className="primary"
              disabled={busy || stale || !valid}
              onClick={() => {
                if (mapping) {
                  select(selected);
                  go("view");
                  window.scrollTo(0, 0);
                } else proceed();
              }}
            >
              {busy
                ? "Checking…"
                : mapping
                  ? "Preview seats"
                  : stage === "quote"
                    ? "Hold seats"
                    : "Continue"}
              <Icon name={mapping ? "expand" : "next"} />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
