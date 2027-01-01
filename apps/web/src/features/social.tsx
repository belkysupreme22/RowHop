"use client";
import { useEffect, useState } from "react";

const names = { google: "Google", apple: "Apple" };
type Provider = keyof typeof names;
const pending = "rowhop.invitation";
export function resumeInvite() {
  try {
    const saved = sessionStorage.getItem(pending);
    sessionStorage.removeItem(pending);
    if (!saved) return "";
    const { expiresAt, token } = JSON.parse(saved);
    return expiresAt > Date.now() && typeof token === "string" ? token : "";
  } catch {
    return "";
  }
}
export function Social({ invitation }: { invitation?: string }) {
  const [providers, setProviders] = useState<Provider[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  useEffect(() => {
    setError(new URLSearchParams(location.search).has("failed"));
    fetch("/api/auth/providers")
      .then((r) => r.json())
      .then((values) => {
        if (Array.isArray(values))
          setProviders(values.filter((v) => v === "apple" || v === "google"));
      })
      .catch(() => setProviders([]));
  }, []);
  async function start(provider: Provider) {
    setBusy(true);
    try {
      const target = invitation
        ? "/join"
        : location.pathname === "/seats"
          ? new URLSearchParams(location.search).get("event") === "football"
            ? "/seats?event=football&resume=1"
            : "/seats?resume=1"
          : location.pathname === "/groups"
            ? `/groups${location.search}`
            : "/tickets";
      const response = await fetch("/api/auth/sign-in/social", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          provider,
          callbackURL: target,
          errorCallbackURL: invitation ? "/join?failed=1" : "/login?failed=1",
          disableRedirect: true,
        }),
      });
      if (!response.ok) throw Error();
      const destination = new URL((await response.json()).url);
      if (
        destination.origin !==
        (provider === "google" ? "https://accounts.google.com" : "https://appleid.apple.com")
      )
        throw Error();
      if (invitation)
        sessionStorage.setItem(
          pending,
          JSON.stringify({ token: invitation, expiresAt: Date.now() + 600000 }),
        );
      location.assign(destination.href);
    } catch {
      setBusy(false);
      setError(true);
    }
  }
  return (
    <>
      {error && <p role="alert">Social sign-in didn’t finish. Try again or use your email.</p>}
      {providers.map((provider) => (
        <button
          className="social"
          key={provider}
          disabled={busy}
          type="button"
          onClick={() => start(provider)}
        >
          Continue with {names[provider]}
        </button>
      ))}
      {providers.length > 0 && <p className="divider">or use email</p>}
    </>
  );
}
