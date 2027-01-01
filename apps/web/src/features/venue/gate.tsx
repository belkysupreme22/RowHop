import { client, type Model } from "@rowhop/contracts";
import { useEffect, useRef, useState } from "react";
import type { Assignment } from "./venue";

const decisions = {
  admit: "Admit one",
  duplicate: "Already admitted",
  invalid: "Unknown pass",
  wrong_event: "Wrong event",
  suspended: "Suspended · Review pending",
  revoked: "Pass revoked",
  outside_window: "Outside admission window",
};
function Camera({ read, stop }: { read: (code: string) => void; stop: () => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const [error, fail] = useState(false);
  useEffect(() => {
    let active = true,
      stream: MediaStream | undefined,
      timer: number;
    async function start() {
      try {
        const { default: decode } = await import("jsqr");
        if (!active) return;
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: "environment" },
          audio: false,
        });
        const v = video.current;
        if (!active || !v) {
          stream.getTracks().forEach((t) => {
            t.stop();
          });
          return;
        }
        v.srcObject = stream;
        await v.play();
        const canvas = document.createElement("canvas");
        canvas.width = 640;
        canvas.height = Math.max(1, Math.round((640 * v.videoHeight) / v.videoWidth));
        const ctx = canvas.getContext("2d", { willReadFrequently: true });
        if (!ctx) throw Error();
        function frame() {
          if (!active || !ctx || !v) return;
          ctx.drawImage(v, 0, 0, canvas.width, canvas.height);
          const image = ctx.getImageData(0, 0, canvas.width, canvas.height);
          const code = decode(image.data, image.width, image.height);
          if (code) {
            read(code.data);
            return;
          }
          timer = window.setTimeout(frame, 160);
        }
        frame();
      } catch {
        stream?.getTracks().forEach((t) => {
          t.stop();
        });
        if (active) fail(true);
      }
    }
    start();
    return () => {
      active = false;
      clearTimeout(timer);
      stream?.getTracks().forEach((t) => {
        t.stop();
      });
    };
  }, [read]);
  return (
    <>
      {error ? (
        <p role="alert">Camera unavailable. Close the camera and paste a gate code.</p>
      ) : (
        <video muted playsInline ref={video} />
      )}
      <button type="button" onClick={stop}>
        Close camera
      </button>
    </>
  );
}
export function Gate({ show }: { show: Assignment }) {
  const [camera, open] = useState(false),
    [code, set] = useState(""),
    [busy, work] = useState(false),
    [error, notice] = useState("");
  const [decision, record] = useState<Model["ScanResult"]>();
  const [replay, mark] = useState(false);
  const pending = useRef<{ key: string; body: Model["Scan"] } | null>(null);
  async function check(value: string) {
    open(false);
    set("");
    record(undefined);
    notice("");
    work(true);
    try {
      const deviceId = localStorage.getItem("rowhop.gate.device") ?? crypto.randomUUID();
      localStorage.setItem("rowhop.gate.device", deviceId);
      pending.current ??= {
        key: crypto.randomUUID(),
        body: { performanceId: show.id, gate: show.gate ?? "", deviceId, credential: value.trim() },
      };
      const r = await client().POST("/gate/scans", {
        params: { header: { "Idempotency-Key": pending.current.key } },
        body: pending.current.body,
        signal: AbortSignal.timeout(10000),
      });
      if (r.response.status >= 500) throw Error();
      pending.current = null;
      if (!r.data) {
        notice(
          r.response.status === 403
            ? "Access denied. Check gate assignment."
            : "Invalid request. Do not admit.",
        );
        return;
      }
      mark(r.response.headers.get("Idempotent-Replay") === "true");
      record(r.data);
    } catch {
      notice("No verified decision. Do not admit. Reconnect and retry the same scan.");
    } finally {
      work(false);
    }
  }
  return (
    <>
      <p>Online only · Opens two hours before start and closes three hours after start.</p>
      {decision && (
        <div className="verdict" role="status" data-admit={decision.result === "admit" && !replay}>
          <small>
            {replay
              ? "Previous decision · Do not admit again"
              : decision.result === "admit"
                ? "Verified"
                : "Do not admit"}
          </small>
          <h2>
            {replay && decision.result === "admit"
              ? "Already processed"
              : decisions[decision.result]}
          </h2>
          {new Date(decision.scannedAt).toLocaleTimeString()}
        </div>
      )}
      {error && <p role="alert">{error}</p>}
      {busy ? (
        <p>Checking pass…</p>
      ) : pending.current ? (
        <button className="primary" type="button" onClick={() => check("")}>
          Retry same scan
        </button>
      ) : camera ? (
        <Camera read={check} stop={() => open(false)} />
      ) : (
        <>
          <button
            className="primary"
            type="button"
            onClick={() => {
              record(undefined);
              notice("");
              open(true);
            }}
          >
            Scan QR
          </button>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              check(code);
            }}
          >
            <label>
              Gate code
              <input
                type="password"
                autoComplete="off"
                value={code}
                onChange={(e) => {
                  record(undefined);
                  set(e.target.value);
                }}
              />
            </label>
            <button type="submit" disabled={!code.trim()}>
              Check pass
            </button>
          </form>
        </>
      )}
    </>
  );
}
