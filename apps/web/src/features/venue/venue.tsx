"use client";
import { useEffect, useState } from "react";
import { when } from "../groups/links";
import { Gate } from "./gate";
import { Operations } from "./operations";
export type Assignment = {
  id: string;
  title: string;
  startsAt: string;
  gate: string | null;
  manage: boolean;
};
async function auth(path: string, body: object) {
  const response = await fetch(`/api/staff-auth/${path}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!response.ok) throw Error();
  return response.json();
}
function SignIn() {
  const [second, verify] = useState(false),
    [error, flag] = useState(false),
    [busy, set] = useState(false);
  async function submit(f: FormData) {
    set(true);
    flag(false);
    try {
      if (second) {
        await auth("two-factor/verify-totp", { code: f.get("code") });
        location.reload();
      } else {
        const r = await auth("sign-in/email", {
          email: f.get("email"),
          password: f.get("password"),
        });
        if (!r.twoFactorRedirect) throw Error();
        verify(true);
      }
    } catch {
      flag(true);
    } finally {
      set(false);
    }
  }
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        submit(new FormData(e.currentTarget));
      }}
    >
      <small>RowHop · Venue staff</small>
      <h1>{second ? "Verify access" : "Staff sign in"}</h1>
      {second ? (
        <label>
          Authenticator code
          <input
            name="code"
            inputMode="numeric"
            autoComplete="one-time-code"
            required
            pattern="[0-9]{6}"
          />
        </label>
      ) : (
        <>
          <label>
            Staff email
            <input type="email" name="email" autoComplete="username" required />
          </label>
          <label>
            Password
            <input type="password" name="password" autoComplete="current-password" required />
          </label>
        </>
      )}
      {error && (
        <p role="alert">Couldn’t verify access. Check your staff credentials and try again.</p>
      )}
      <button type="submit" className="primary" disabled={busy}>
        {second ? "Verify access" : "Continue"}
      </button>
    </form>
  );
}
export function Venue({ gate = false }: { gate?: boolean }) {
  const [shows, set] = useState<Assignment[] | null>(),
    [index, choose] = useState(0);
  useEffect(() => {
    fetch("/api/v1/ops/assignments")
      .then(async (r) => {
        if (!r.ok) return set(null);
        const data: Assignment[] = await r.json();
        set(data.filter((s) => (gate ? s.gate : s.manage)));
      })
      .catch(() => set(null));
  }, [gate]);
  if (shows === undefined) return <p>Checking staff access…</p>;
  if (!shows) return <SignIn />;
  const show = shows[index];
  return (
    <div className="venue">
      <div className="staffbar">
        <a href={gate ? "/ops" : "/gate"}>{gate ? "Operations" : "Gate scanner"} ↗</a>
        <button type="button" onClick={() => auth("sign-out", {}).then(() => location.reload())}>
          Sign out
        </button>
      </div>
      <h1>{gate ? "Gate scanner" : "Venue operations"}</h1>
      {show ? (
        <>
          <details className="assign">
            <summary>
              {show.title} · {when(show.startsAt)} {gate && `· ${show.gate}`}
            </summary>
            {shows.map((s, i) => (
              <button
                key={s.id + s.gate}
                type="button"
                aria-pressed={index === i}
                onClick={(e) => {
                  choose(i);
                  e.currentTarget.closest("details")?.removeAttribute("open");
                }}
              >
                {s.title} · {when(s.startsAt)} {gate && s.gate}
              </button>
            ))}
          </details>
          {gate ? (
            <Gate key={show.id + show.gate} show={show} />
          ) : (
            <Operations key={show.id} show={show} />
          )}
        </>
      ) : (
        <p>No active assignments for this role.</p>
      )}
    </div>
  );
}
