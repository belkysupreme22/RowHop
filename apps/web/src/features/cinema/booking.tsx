"use client";
import { client, type Model } from "@rowhop/contracts";
import { useEffect, useRef, useState } from "react";
import { Counter, Icon } from "../controls";
import { readDraft } from "../draft";
import { Login } from "../identity";
import { cinemaId, day, money, screenings, time } from "../schedule";
import { MapView, Sessions } from "./map";
import { Preview } from "./preview";
import { Receipt } from "./receipt";
import { useInventory } from "./use-inventory";

type Show = Model["Show"];
type Stage = "map" | "view" | "login" | "quote";
const api = client();
export function Cinema() {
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
  const { snapshot, choices, stale } = useInventory(hold ? "" : (show?.id ?? ""), party);
  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const holdId = params.get("hold");
    async function start() {
      const all = await screenings();
      setShows(all);
      if (holdId) {
        const result = await api.GET("/holds/{holdId}", { params: { path: { holdId } } });
        if (!result.data) throw Error("Open My tickets to recover your active hold.");
        confirm(result.data);
        return;
      }
      if (!all.length) throw Error("No upcoming screenings.");
      const draft = readDraft();
      if (draft?.eventId === cinemaId) {
        count(draft.party);
        prefer(draft.preference === "centre" ? "central" : draft.preference);
      }
      const resume = params.has("resume")
        ? JSON.parse(sessionStorage.getItem("seat-selection") ?? "null")
        : null;
      const current = all.find((s) => s.id === (resume?.show ?? params.get("show"))) ?? all[0];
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
          : "Couldn’t load screenings. Please try again.",
      ),
    );
  }, []);
  const suggested = (choices.find((c) => c.reason === preferred) ?? choices[0])?.seatIds ?? [];
  const selected = ids ?? suggested;
  const seats = snapshot?.seats.filter((s) => selected.includes(s.id)) ?? [];
  const total = seats.reduce((sum, s) => sum + s.priceMinor, 0);
  const valid = seats.length === party && seats.every((s) => s.status === "available");
  function reset(next: Show, size: number) {
    if (busy) return;
    choose(next);
    count(size);
    select(null);
    notice("");
    price(undefined);
    go("map");
    history.replaceState(null, "", `/seats?show=${next.id}`);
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
          history.replaceState(null, "", `/seats?hold=${result.data.id}`);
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
            JSON.stringify({ show: show.id, ids: selected }),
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
        <p role="status">{error || (stale ? "Screening unavailable." : "Loading Screen One…")}</p>
        {(error || stale) && (
          <a className="primary" href="/seats">
            Refresh screenings
          </a>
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
  const gap = seats.some(
    (seat, i) =>
      i > 0 &&
      (seat.label[0] !== seats[i - 1].label[0] ||
        [5, 13].includes(+seat.label.slice(1)) ||
        +seat.label.slice(1) !== +seats[i - 1].label.slice(1) + 1),
  );
  return (
    <div className="booking">
      <div className="bar topbar">
        {mapping ? (
          <a href={`/events/${cinemaId}`} aria-label="Back to Umbra">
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
        <h1>{stage === "quote" ? "Review seats" : "Screen One"}</h1>
        <span>Umbra</span>
      </div>
      <div className="booking-grid">
        <div>
          {mapping ? (
            <MapView seats={snapshot.seats} selected={selected} pick={pick} />
          ) : (
            <Preview
              seats={seats}
              sold={snapshot.seats.filter((s) => s.status === "sold").map((s) => s.label)}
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
              <Sessions shows={shows} current={show} choose={(s) => reset(s, party)} />
              <div className="bar">
                <span>
                  {seats.length} of {party} selected
                </span>
                <button type="button" className="text" onClick={() => select(null)}>
                  Best available
                </button>
              </div>
              {!choices.length && (
                <p>No adjacent block available. Select individually or change time.</p>
              )}
            </>
          ) : (
            <>
              <h3>Umbra</h3>
              <p>
                {day(show)} · {time(show)} · Screen One
              </p>
              {seats.map((s) => (
                <div key={s.id} className="line">
                  <span>
                    Row {s.label[0]} · Seat {s.label.slice(1)}
                  </span>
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
                (stale ? "Reconnecting to Screen One…" : "A seat was just taken. Choose again.")}
            </p>
          )}
          <div className="paybar">
            <div>
              <small>{seats.map((s) => s.label).join(", ") || "No seats"}</small>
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
