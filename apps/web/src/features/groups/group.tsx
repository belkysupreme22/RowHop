"use client";
import { client, type Model } from "@rowhop/contracts";
import { useEffect, useState } from "react";
import { Login } from "../identity";
import { Board } from "./board";
import { Create, type Draft } from "./create";

export function Group() {
  const [login, signIn] = useState(false);
  const [draft, setDraft] = useState<Draft>();
  const [plan, set] = useState<Model["Plan"]>();
  const [error, notice] = useState("");
  useEffect(() => {
    const planId = new URLSearchParams(location.search).get("id");
    let stream: EventSource | undefined,
      closed = false;
    let request = 0;
    function unavailable() {
      stream?.close();
      notice("This plan is unavailable. Check your invitation or sign in with the invited email.");
    }
    async function load() {
      const n = ++request;
      if (!planId) {
        const me = await client().GET("/me");
        if (!me.data) {
          signIn(true);
          return;
        }
        const value = JSON.parse(sessionStorage.getItem("group-draft") ?? "null");
        if (value?.seats?.length) setDraft(value);
        else unavailable();
        return;
      }
      const r = await client().GET("/plans/{planId}", { params: { path: { planId } } });
      if (closed || n !== request) return;
      if (r.response.status === 401) {
        stream?.close();
        signIn(true);
        return;
      }
      if (!r.data) {
        unavailable();
        return;
      }
      set((current) => (current && current.version > r.data.version ? current : r.data));
      if (!stream) {
        stream = new EventSource(`/api/v1/plans/${planId}/stream?after=${r.data.revision}`);
        stream.addEventListener("plan", refresh);
        stream.addEventListener("revoked", unavailable);
        stream.onerror = () => {
          if (stream?.readyState === EventSource.CLOSED) unavailable();
        };
      }
    }
    function refresh() {
      load().catch(unavailable);
    }
    refresh();
    window.addEventListener("focus", refresh);
    const timer = setInterval(refresh, 15000);
    return () => {
      closed = true;
      stream?.close();
      clearInterval(timer);
      window.removeEventListener("focus", refresh);
    };
  }, []);
  if (login) return <Login onSuccess={() => location.reload()} />;
  if (error)
    return (
      <section>
        <p role="alert">{error}</p>
        <a href="/tickets" className="primary">
          My tickets
        </a>
      </section>
    );
  if (draft) return <Create draft={draft} />;
  return plan ? (
    <Board
      plan={plan}
      update={(next) =>
        set((current) => (current && current.version > next.version ? current : next))
      }
    />
  ) : (
    <p role="status">Loading your group…</p>
  );
}
