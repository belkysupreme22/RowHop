import type { Model } from "@rowhop/contracts";
import { useState } from "react";
import { money, seatName } from "../schedule";
import { Move } from "./move";
export function Member({
  plan,
  m,
  edit,
  mine,
}: {
  plan: Model["Plan"];
  m: Model["Member"];
  edit?: (change: Model["Change"]) => void;
  mine: boolean;
}) {
  const [replace, show] = useState(false);
  return (
    <div className="friend">
      <div className="bar">
        <b>{mine ? "You" : m.displayName}</b>
        <span className={m.vote}>{m.vote}</span>
      </div>
      <p>
        {seatName(m.label ?? "")} · {money(m.priceMinor ?? 0)}
      </p>
      {edit && (
        <details open={m.vote === "declined" || !m.available}>
          <summary>Manage seat {m.label}</summary>
          <Move member={m} plan={plan} edit={edit} />
          {!mine && (
            <>
              <div className="options">
                <button type="button" onClick={() => show(!replace)}>
                  Replace
                </button>
                <button type="button" onClick={() => edit({ action: "keep_extra" })}>
                  Keep extra
                </button>
                <button type="button" onClick={() => edit({ action: "release" })}>
                  Release
                </button>
              </div>
              {replace && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    const f = new FormData(e.currentTarget);
                    edit({
                      action: "replace",
                      replacementName: String(f.get("name")),
                      replacementEmail: String(f.get("email")),
                    });
                  }}
                >
                  <label>
                    New name
                    <input name="name" required maxLength={60} />
                  </label>
                  <label>
                    New email
                    <input name="email" type="email" required />
                  </label>
                  <button type="submit">Confirm replacement</button>
                </form>
              )}
              <p>
                Release removes this seat. Keep extra puts it on your bill. Either choice removes
                the invitation.
              </p>
            </>
          )}
        </details>
      )}
    </div>
  );
}
