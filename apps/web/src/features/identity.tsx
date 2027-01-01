"use client";
import { Link } from "@farm.js/core";
import { client, type Model } from "@rowhop/contracts";
import { useEffect, useState } from "react";
import { readDraft } from "./draft";
import { InviteInfo, PlanLinks } from "./groups/links";
import { HoldLinks } from "./hold-links";
import { Wallet } from "./payments/wallet";
import { resumeInvite, Social } from "./social";

class SignInFailure extends Error {
  constructor(
    readonly status: number,
    readonly wait: number,
  ) {
    super("Sign-in failed");
  }
}
async function post(path: string, body: object) {
  const result = await fetch(`/api/auth/${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!result.ok)
    throw new SignInFailure(
      result.status,
      Number(result.headers.get("x-retry-after") ?? result.headers.get("retry-after")) || 60,
    );
}
export function Login({ onSuccess, invitation }: { onSuccess?: () => void; invitation?: string }) {
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);
  const [wait, retry] = useState(0);
  const sandbox = ready && location.origin === "http://127.0.0.1:4810";
  useEffect(() => {
    if (!wait) return;
    const timer = setTimeout(() => retry(wait - 1), 1000);
    return () => clearTimeout(timer);
  }, [wait]);
  const [email, setEmail] = useState("");
  const [otp, setOtp] = useState("");
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function submit() {
    if (busy || wait || !ready) return;
    setBusy(true);
    try {
      if (!sent) {
        await post("email-otp/send-verification-otp", { email: email.trim(), type: "sign-in" });
        setSent(true);
        setError("");
      } else {
        await post("sign-in/email-otp", { email, otp });
        if (onSuccess) onSuccess();
        else location.replace("/tickets");
      }
    } catch (e) {
      if (e instanceof SignInFailure && e.status === 429) {
        retry(Math.max(1, Math.ceil(e.wait)));
        setError("");
      } else
        setError(
          !(e instanceof SignInFailure)
            ? "Can’t reach RowHop. Check your connection and retry."
            : e.status >= 500
              ? "The sign-in service is temporarily unavailable. Please retry shortly."
              : e.status === 403
                ? "Sign-in was refused. Reopen RowHop at its original address."
                : sent
                  ? "Check the latest code or request a new one."
                  : "Check the email address and try again.",
        );
    } finally {
      setBusy(false);
    }
  }
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
    >
      <h1>{sent ? "Check your email" : "Sign in"}</h1>
      {!sent && <Social invitation={invitation} />}
      <p>{sent ? `Enter the six digits sent to ${email}.` : "Get a one-time code to continue."}</p>
      {sent ? (
        <label>
          Verification code
          <input
            required
            autoComplete="one-time-code"
            inputMode="numeric"
            pattern="[0-9]{6}"
            value={otp}
            onChange={(e) => setOtp(e.target.value)}
          />
        </label>
      ) : (
        <label>
          Email address
          <input
            required
            type="email"
            disabled={!ready}
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </label>
      )}
      {sandbox && (
        <p>
          Sandbox codes arrive in the{" "}
          <a
            style={{ color: "var(--gold)" }}
            target="_blank"
            rel="noreferrer"
            href="http://127.0.0.1:4811/"
          >
            local inbox ↗
          </a>
          . Open the newest message for your address.
        </p>
      )}
      {wait > 0 && <p role="status">Too many requests. Try again in {wait}s.</p>}
      {error && <p role="alert">{error}</p>}
      <button disabled={!ready || busy || wait > 0} className="primary" type="submit">
        {sent ? "Verify code" : "Send code"}
      </button>
      {sent && (
        <button
          disabled={busy}
          type="button"
          onClick={() => {
            setSent(false);
            setOtp("");
            setError("");
          }}
        >
          Change email or resend
        </button>
      )}
    </form>
  );
}
export function Private({ join = false }: { join?: boolean }) {
  const [profile, setProfile] = useState<Model["Me"] | null>();
  const [message, notice] = useState("");
  const [title, setTitle] = useState("");
  const [token, setToken] = useState("");
  useEffect(() => {
    if (join) {
      const returning = resumeInvite();
      const value = location.hash.slice(1) || returning;
      if (value) setToken(value);
      if (location.hash) history.replaceState(null, "", "/join");
    }
    const reload = (e: PageTransitionEvent) => {
      if (e.persisted) location.reload();
    };
    window.addEventListener("pageshow", reload);
    const draft = readDraft();
    if (draft)
      client()
        .GET("/events/{eventId}", { params: { path: { eventId: draft.eventId } } })
        .then(({ data }) => setTitle(data?.title ?? ""))
        .catch(() => setTitle(""));
    client()
      .GET("/me", { cache: "no-store" })
      .then(({ response, data }) => {
        if (response.status === 401) setProfile(null);
        else if (data) setProfile(data);
        else notice("Unable to load your account.");
      })
      .catch(() => notice("Unable to load your account."));
    return () => window.removeEventListener("pageshow", reload);
  }, [join]);
  async function claim() {
    const result = await client()
      .POST("/invitations/claim", {
        params: { header: { "Idempotency-Key": crypto.randomUUID() } },
        body: { token },
      })
      .catch(() => null);
    if (result?.data) {
      const { data } = await client().GET("/plans/{planId}", {
        params: { path: { planId: result.data.planId } },
      });
      if (data) {
        location.replace(`/groups?id=${data.id}`);
        return;
      }
    }
    notice(
      result?.data
        ? "Invitation accepted."
        : result?.response.status === 403
          ? "Sign in with the invited email."
          : "Invitation unavailable. Reopen your original link.",
    );
  }
  if (profile === undefined) return <p role="status">{message || "Checking your account…"}</p>;
  if (!profile)
    return join ? (
      <>
        <InviteInfo token={token} />
        <Login
          invitation={token}
          onSuccess={() =>
            client()
              .GET("/me")
              .then(({ data }) => setProfile(data ?? null))
          }
        />
      </>
    ) : (
      <section>
        <h1>My tickets</h1>
        <Link className="primary" href="/login">
          Sign in to continue
        </Link>
      </section>
    );
  const draft = readDraft();
  return (
    <section>
      <small>{profile.email}</small>
      <h1>{join ? "Your invitation" : "My tickets"}</h1>
      {join && <InviteInfo token={token} />}
      {join ? (
        <button
          className="primary"
          type="button"
          disabled={!token || message === "Invitation accepted."}
          onClick={claim}
        >
          Accept invitation
        </button>
      ) : (
        <>
          <HoldLinks />
          <PlanLinks />
          <Wallet />
          {title && draft && (
            <Link className="primary" href={`/events/${draft.eventId}`}>
              Resume {title} · {draft.party} {draft.party === 1 ? "ticket" : "tickets"}
            </Link>
          )}
        </>
      )}
      <p role="status">
        {message || (join && !token ? "Open your original invitation link." : "")}
      </p>
      <button
        type="button"
        onClick={() =>
          post("sign-out", {})
            .then(() => {
              sessionStorage.removeItem("draft");
              location.replace("/");
            })
            .catch(() => notice("Could not sign out. Try again."))
        }
      >
        Sign out
      </button>
    </section>
  );
}
