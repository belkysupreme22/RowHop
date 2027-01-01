import { client, type Model } from "@rowhop/contracts";
import { useEffect, useState } from "react";
import { format } from "../schedule";
export function when(startsAt: string) {
  return format(startsAt, {
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}
export function InviteInfo({ token }: { token: string }) {
  const [info, set] = useState<Model["Preview"]>();
  useEffect(() => {
    if (!token) return;
    client()
      .POST("/invitations/preview", { body: { token } })
      .then((r) => set(r.data))
      .catch(() => set(undefined));
  }, [token]);
  return info ? (
    <section>
      <small>Group invitation · {info.venueName}</small>
      <h2>{info.eventTitle}</h2>
      <p>
        {when(info.startsAt)} · Verify your invited email to see your seat. You can decide
        afterwards.
      </p>
    </section>
  ) : null;
}
export function PlanLinks() {
  const [plans, set] = useState<Model["Plan"][]>([]);
  useEffect(() => {
    client()
      .GET("/me/plans")
      .then((r) => set(r.data ?? []))
      .catch(() => set([]));
  }, []);
  return (
    <>
      {plans.map((p) => (
        <a key={p.id} className="heldlink" href={`/groups?id=${p.id}`}>
          {p.eventTitle} · Group of {p.members.length} · {p.state}
        </a>
      ))}
    </>
  );
}
